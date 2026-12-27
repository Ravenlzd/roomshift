import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { getStripe, isStripeConfigured } from "@/lib/stripe";

export const runtime = "nodejs";

export async function POST() {
  try {
    if (!isStripeConfigured()) return NextResponse.json({ error: "Stripe test configuration is incomplete." }, { status: 503 });
    if (!isSupabaseAdminConfigured()) return NextResponse.json({ error: "Account billing is not configured." }, { status: 503 });
    const auth = await createSupabaseServerClient();
    const { data: { user }, error } = await auth.auth.getUser();
    if (error || !user) return NextResponse.json({ error: "Sign in before starting checkout." }, { status: 401 });

    const stripe = getStripe();
    const db = createSupabaseAdminClient();
    const { data: current } = await db.from("roomshift_subscriptions").select("stripe_customer_id,status").eq("user_id", user.id).maybeSingle();
    if (current?.status === "active" && current.stripe_customer_id) {
      return NextResponse.json({ error: "ROOMSHIFT Plus is already active. Use the billing portal to manage it." }, { status: 409 });
    }

    const priceId = process.env.STRIPE_PRICE_ID!;
    const price = await stripe.prices.retrieve(priceId);
    if (!price.active || price.currency !== "eur" || price.unit_amount !== 1299 || price.recurring?.interval !== "month") {
      return NextResponse.json({ error: "The Stripe test price must be active, €12.99, and billed monthly." }, { status: 503 });
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      customer: current?.stripe_customer_id || undefined,
      customer_email: current?.stripe_customer_id ? undefined : user.email,
      client_reference_id: user.id,
      metadata: { supabase_user_id: user.id },
      subscription_data: { metadata: { supabase_user_id: user.id } },
      success_url: `${process.env.NEXT_PUBLIC_APP_URL}/account?checkout=success`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/account?checkout=cancelled`,
    });
    if (!session.url) return NextResponse.json({ error: "Stripe did not return a checkout URL." }, { status: 502 });
    return NextResponse.json({ url: session.url });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Unable to create checkout.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
