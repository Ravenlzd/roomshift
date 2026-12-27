"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
type AccountData = { email?: string; planTier?: "free" | "plus"; projectCount?: number; projectLimit?: number; subscription: null | { status: string; periodEnd: string; cancelAtPeriodEnd: boolean }; used: number; limit: number };
export default function AccountPanel({ initialEmail }: { initialEmail: string }) {
  const [data, setData] = useState<AccountData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "success") setNotice("Checkout completed. Your plan activates after Stripe confirms the subscription.");
    if (params.get("checkout") === "cancelled") setNotice("Checkout was cancelled.");
    fetch("/api/billing/account", { cache: "no-store" }).then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to load billing details.");
      setData(body as AccountData);
    }).catch(cause => setError(cause instanceof Error ? cause.message : "Unable to load billing details."));
  }, []);
  async function redirectTo(endpoint: string) {
    setBusy(true); setError("");
    try { const response = await fetch(endpoint, { method: "POST" }); const body = await response.json(); if (!response.ok) throw new Error(body.error || "Billing request failed."); window.location.assign(body.url); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Billing request failed."); setBusy(false); }
  }
  async function signOut() { await createSupabaseBrowserClient().auth.signOut(); window.location.assign("/"); }
  const active = data?.subscription?.status === "active";
  return <section className="account-card"><div className="account-top"><div><span className="eyebrow">SIGNED IN</span><p>{data?.email || initialEmail}</p></div><button className="account-quiet" onClick={signOut}>Sign out</button></div>{notice && <p className="success-message">{notice}</p>}{error && <p className="error-message" role="alert">{error}</p>}{!data ? <p className="account-muted">Loading plan details…</p> : active ? <><div className="plan-badge">ROOMSHIFT PLUS · ACTIVE</div><h2>{data.used} of {data.limit} transformations used</h2><div className="usage-bar"><span style={{ width: `${Math.min(100, data.used / data.limit * 100)}%` }}/></div><p className="account-muted">{data.subscription?.cancelAtPeriodEnd ? "Plan ends" : "Next renewal"}: {new Date(data.subscription!.periodEnd).toLocaleDateString()}</p><button className="secondary-button" disabled={busy} onClick={() => redirectTo("/api/billing/portal")}>{busy ? "Opening…" : "Manage subscription"}</button><Link className="account-studio-link" href="/studio">Open the design studio ↗</Link></> : <><div className="plan-badge muted">FREE PLAN</div><h2>Make room for more.</h2><p className="account-muted">{data.used >= 1 ? "Your one free transformation has been used." : "Your account has one free transformation."} Free includes three styles and one room project. Plus includes 20 transformations each month, all styles, and five room projects for €12.99.</p><button className="generate-button" disabled={busy} onClick={() => redirectTo("/api/billing/checkout")}>{busy ? "Opening secure checkout…" : "Start Plus · €12.99/month ↗"}</button><p className="account-muted">Test mode: use Stripe’s test card <code>4242 4242 4242 4242</code> with any future expiry and CVC.</p></>}</section>;
}
