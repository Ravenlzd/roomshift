"use client";
import { useState } from "react";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function AuthForm() {
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const supabase = createSupabaseBrowserClient();
      if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=/account` } });
        if (authError) throw authError;
        if (data.session) window.location.assign("/account");
        else setMessage("Check your email to confirm the account, then sign in.");
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
        window.location.assign("/account");
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to authenticate."); }
    finally { setBusy(false); }
  }

  return <div className="auth-form"><div className="auth-tabs"><button type="button" aria-pressed={mode === "signup"} onClick={() => setMode("signup")}>Create account</button><button type="button" aria-pressed={mode === "signin"} onClick={() => setMode("signin")}>Sign in</button></div><form onSubmit={submit}><label>Email<input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)}/></label><label>Password<input type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={8} required value={password} onChange={event => setPassword(event.target.value)}/></label>{error && <p className="error-message" role="alert">{error}</p>}{message && <p className="success-message" role="status">{message}</p>}<button className="generate-button" disabled={busy}>{busy ? "Working…" : mode === "signup" ? "Create account ↗" : "Sign in ↗"}</button></form><small>Your email is used for account access and subscription management.</small><Link href="/" className="auth-back">Return home</Link></div>;
}
