import Link from "next/link";
import { redirect } from "next/navigation";
import AccountPanel from "@/components/AccountPanel";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
export const dynamic = "force-dynamic";
export default async function AccountPage() {
  if (!isSupabaseConfigured()) return <main className="auth-page"><Link href="/" className="brand">ROOMSHIFT<span>®</span></Link><section className="auth-card"><span className="eyebrow">BILLING SETUP</span><h1>Accounts are next.</h1><p>Connect Supabase and Stripe test credentials to enable account sign-in and checkout.</p><Link className="primary-button" href="/">Back to ROOMSHIFT</Link></section></main>;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return <main className="auth-page"><Link href="/" className="brand">ROOMSHIFT<span>®</span></Link><section className="auth-card account-wrap"><span className="eyebrow">YOUR ROOMSHIFT ACCOUNT</span><h1>Plan and billing.</h1><AccountPanel initialEmail={user.email || ""}/></section></main>;
}
