import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
export const runtime = "nodejs";
export async function GET() {
  try {
    if (!isSupabaseAdminConfigured()) return NextResponse.json({ error: "Billing database is not configured." }, { status: 503 });
    const auth = await createSupabaseServerClient();
    const { data: { user } } = await auth.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    const db = createSupabaseAdminClient();
    const { data: subscription, error } = await db.from("roomshift_subscriptions").select("status,current_period_start,current_period_end,cancel_at_period_end,stripe_customer_id").eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    const isPlus = subscription?.status === "active" && new Date(subscription.current_period_end).getTime() > Date.now();
    const usageQuery = db.from("roomshift_generation_usage").select("id", { count: "exact", head: true }).eq("user_id", user.id).in("status", ["reserved", "completed"]);
    const { count, error: usageError } = isPlus && subscription?.current_period_start
      ? await usageQuery.eq("plan_tier", "plus").eq("period_start", subscription.current_period_start)
      : await usageQuery;
    if (usageError) throw usageError;
    const used = count || 0;
    const { count: projectCount, error: projectError } = await db.from("roomshift_projects").select("id", { count: "exact", head: true }).eq("user_id", user.id);
    if (projectError) throw projectError;
    return NextResponse.json({ email: user.email, planTier: isPlus ? "plus" : "free", subscription: subscription ? { status: subscription.status, periodEnd: subscription.current_period_end, cancelAtPeriodEnd: subscription.cancel_at_period_end } : null, used, limit: isPlus ? 20 : 1, projectCount: projectCount || 0, projectLimit: isPlus ? 5 : 1, freeStyles: ["Scandinavian", "Japandi", "Cozy"] });
  } catch { return NextResponse.json({ error: "Unable to load billing details." }, { status: 500 }); }
}
