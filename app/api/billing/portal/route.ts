import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";
export const runtime = "nodejs";
export async function POST() {
  try {
    if (!isSupabaseAdminConfigured()) return NextResponse.json({ error: "Account billing is not configured." }, { status: 503 });
    const auth = await createSupabaseServerClient();
    const { data: { user } } = await auth.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in to manage billing." }, { status: 401 });
    const db = createSupabaseAdminClient();
    const { data: subscription } = await db.from("roomshift_subscriptions").select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
    if (!subscription?.stripe_customer_id) return NextResponse.json({ error: "No billing profile exists yet." }, { status: 404 });
    const portal = await getStripe().billingPortal.sessions.create({ customer: subscription.stripe_customer_id, return_url: `${process.env.NEXT_PUBLIC_APP_URL}/account` });
    return NextResponse.json({ url: portal.url });
  } catch (cause) { return NextResponse.json({ error: cause instanceof Error ? cause.message : "Unable to open billing portal." }, { status: 500 }); }
}
