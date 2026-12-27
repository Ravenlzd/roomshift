import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!secret || !signature) return NextResponse.json({ error: "Webhook signature configuration is missing." }, { status: 400 });
  if (!isSupabaseAdminConfigured()) return NextResponse.json({ error: "Billing database is not configured." }, { status: 503 });

  let event: Stripe.Event;
  try { event = getStripe().webhooks.constructEvent(await request.text(), signature, secret); }
  catch { return NextResponse.json({ error: "Invalid Stripe webhook signature." }, { status: 400 }); }

  if (event.type.startsWith("customer.subscription.")) {
    const subscription = event.data.object as Stripe.Subscription;
    const userId = subscription.metadata.supabase_user_id;
    if (!userId) return NextResponse.json({ error: "Subscription is missing its ROOMSHIFT user reference." }, { status: 400 });
    const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
    const activeItem = subscription.items.data[0];
    if (!activeItem) return NextResponse.json({ error: "Subscription has no billable item." }, { status: 400 });
    const db = createSupabaseAdminClient();
    const { error } = await db.from("roomshift_subscriptions").upsert({
      user_id: userId,
      stripe_customer_id: customerId,
      stripe_subscription_id: subscription.id,
      status: subscription.status,
      current_period_start: new Date(activeItem.current_period_start * 1000).toISOString(),
      current_period_end: new Date(activeItem.current_period_end * 1000).toISOString(),
      cancel_at_period_end: subscription.cancel_at_period_end,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    if (error) return NextResponse.json({ error: "Unable to save subscription state." }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
