create extension if not exists pgcrypto;

create table if not exists public.roomshift_subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stripe_customer_id text not null unique,
  stripe_subscription_id text not null unique,
  status text not null,
  current_period_start timestamptz not null,
  current_period_end timestamptz not null,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.roomshift_subscriptions enable row level security;
drop policy if exists "Users can read their own subscription" on public.roomshift_subscriptions;
create policy "Users can read their own subscription" on public.roomshift_subscriptions
  for select to authenticated using (auth.uid() = user_id);

create table if not exists public.roomshift_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);
create index if not exists roomshift_projects_user_idx on public.roomshift_projects(user_id, created_at);
alter table public.roomshift_projects enable row level security;
drop policy if exists "Users can read their own projects" on public.roomshift_projects;
create policy "Users can read their own projects" on public.roomshift_projects
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users can delete their own projects" on public.roomshift_projects;
create policy "Users can delete their own projects" on public.roomshift_projects
  for delete to authenticated using (auth.uid() = user_id);

create table if not exists public.roomshift_generation_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period_start timestamptz not null,
  plan_tier text not null check (plan_tier in ('free','plus')),
  project_id uuid references public.roomshift_projects(id) on delete set null,
  design_id uuid,
  status text not null check (status in ('reserved','completed','released')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists roomshift_generation_usage_user_period_idx
  on public.roomshift_generation_usage(user_id, period_start, plan_tier, status);
alter table public.roomshift_generation_usage enable row level security;
drop policy if exists "Users can read their own generation usage" on public.roomshift_generation_usage;
create policy "Users can read their own generation usage" on public.roomshift_generation_usage
  for select to authenticated using (auth.uid() = user_id);

create table if not exists public.roomshift_designs (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references public.roomshift_projects(id) on delete cascade,
  title text not null,
  style text not null,
  room_type text not null,
  measurements jsonb,
  is_saved boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.roomshift_designs add column if not exists is_saved boolean not null default false;
alter table public.roomshift_designs add column if not exists measurements jsonb;
alter table public.roomshift_designs add column if not exists project_id uuid references public.roomshift_projects(id) on delete cascade;
create index if not exists roomshift_designs_user_created_idx on public.roomshift_designs(user_id, created_at desc);
create index if not exists roomshift_designs_project_created_idx on public.roomshift_designs(project_id, created_at desc);
alter table public.roomshift_designs enable row level security;
drop policy if exists "Users can read their own designs" on public.roomshift_designs;
create policy "Users can read their own designs" on public.roomshift_designs
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users can delete their own designs" on public.roomshift_designs;
create policy "Users can delete their own designs" on public.roomshift_designs
  for delete to authenticated using (auth.uid() = user_id);

create or replace function public.reserve_roomshift_generation(p_user_id uuid, p_project_id uuid)
returns table(allowed boolean, reason text, usage_id uuid, used integer, monthly_limit integer, period_end timestamptz, plan_tier text)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  active_subscription public.roomshift_subscriptions%rowtype;
  current_usage integer;
  reservation_id uuid;
  tier text := 'free';
  period_start timestamptz := to_timestamp(0);
  limit_count integer := 1;
begin
  if auth.uid() is not null and auth.uid() <> p_user_id then raise exception 'User mismatch'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  if not exists (select 1 from public.roomshift_projects where id = p_project_id and user_id = p_user_id) then
    return query select false, 'project_required'::text, null::uuid, 0, 1, null::timestamptz, 'free'::text;
    return;
  end if;
  select * into active_subscription from public.roomshift_subscriptions
    where user_id = p_user_id and status = 'active' and current_period_end > now() for update;
  if found then
    tier := 'plus'; period_start := active_subscription.current_period_start; limit_count := 20;
    select count(*)::integer into current_usage from public.roomshift_generation_usage
      where user_id = p_user_id and period_start = active_subscription.current_period_start
        and plan_tier = 'plus' and status in ('reserved','completed');
    if current_usage >= limit_count then
      return query select false, 'period_limit_reached'::text, null::uuid, current_usage, limit_count, active_subscription.current_period_end, tier;
      return;
    end if;
  else
    select count(*)::integer into current_usage from public.roomshift_generation_usage
      where user_id = p_user_id and status in ('reserved','completed');
    if current_usage >= 1 then
      return query select false, 'free_trial_used'::text, null::uuid, current_usage, 1, null::timestamptz, tier;
      return;
    end if;
  end if;
  insert into public.roomshift_generation_usage(user_id, period_start, plan_tier, project_id, status)
    values (p_user_id, period_start, tier, p_project_id, 'reserved') returning id into reservation_id;
  return query select true, 'reserved'::text, reservation_id, current_usage + 1, limit_count, active_subscription.current_period_end, tier;
end;
$$;

create or replace function public.create_roomshift_project(p_user_id uuid, p_name text)
returns table(created boolean, project_id uuid, project_name text, reason text, project_limit integer)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  project_count integer;
  project_cap integer := 1;
  new_id uuid;
  clean_name text := btrim(p_name);
begin
  if auth.uid() is not null and auth.uid() <> p_user_id then raise exception 'User mismatch'; end if;
  if char_length(clean_name) < 1 or char_length(clean_name) > 60 then
    return query select false, null::uuid, null::text, 'invalid_name'::text, 1; return;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 1));
  if exists (select 1 from public.roomshift_subscriptions where user_id = p_user_id and status = 'active' and current_period_end > now()) then project_cap := 5; end if;
  select count(*)::integer into project_count from public.roomshift_projects where user_id = p_user_id;
  if project_count >= project_cap then
    return query select false, null::uuid, null::text, 'project_limit_reached'::text, project_cap; return;
  end if;
  insert into public.roomshift_projects(user_id, name) values (p_user_id, clean_name)
    on conflict (user_id, name) do nothing returning id into new_id;
  if new_id is null then return query select false, null::uuid, null::text, 'duplicate_name'::text, project_cap; return; end if;
  return query select true, new_id, clean_name, 'created'::text, project_cap;
end;
$$;

create or replace function public.complete_roomshift_generation(p_usage_id uuid, p_design_id uuid)
returns boolean language sql security definer set search_path = public, pg_temp as $$
  with changed as (
    update public.roomshift_generation_usage set status = 'completed', design_id = p_design_id, completed_at = now()
    where id = p_usage_id and status = 'reserved' returning 1
  ) select exists(select 1 from changed);
$$;
create or replace function public.release_roomshift_generation(p_usage_id uuid)
returns boolean language sql security definer set search_path = public, pg_temp as $$
  with changed as (
    update public.roomshift_generation_usage set status = 'released'
    where id = p_usage_id and status = 'reserved' returning 1
  ) select exists(select 1 from changed);
$$;

revoke all on function public.reserve_roomshift_generation(uuid, uuid) from public, anon, authenticated;
revoke all on function public.create_roomshift_project(uuid, text) from public, anon, authenticated;
revoke all on function public.complete_roomshift_generation(uuid, uuid) from public, anon, authenticated;
revoke all on function public.release_roomshift_generation(uuid) from public, anon, authenticated;
grant execute on function public.reserve_roomshift_generation(uuid, uuid) to service_role;
grant execute on function public.create_roomshift_project(uuid, text) to service_role;
grant execute on function public.complete_roomshift_generation(uuid, uuid) to service_role;
grant execute on function public.release_roomshift_generation(uuid) to service_role;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('roomshift-designs', 'roomshift-designs', false, 15728640, array['image/png'])
on conflict (id) do update set public = false, file_size_limit = 15728640, allowed_mime_types = array['image/png'];
