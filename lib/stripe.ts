import Stripe from "stripe";
export function isStripeConfigured() { return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_ID && process.env.NEXT_PUBLIC_APP_URL); }
export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe is not configured.");
  const mode = process.env.STRIPE_MODE || (process.env.NODE_ENV === "production" ? "live" : "test");
  if (mode !== "test" && mode !== "live") throw new Error("STRIPE_MODE must be test or live.");
  if (mode === "test" && !key.startsWith("sk_test_")) throw new Error("Stripe test mode requires a test secret key.");
  if (mode === "live" && !key.startsWith("sk_live_")) throw new Error("Stripe live mode requires a live secret key.");
  return new Stripe(key);
}
