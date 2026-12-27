import Link from "next/link";
import AuthForm from "@/components/AuthForm";

export default function LoginPage() {
  return <main className="auth-page"><Link href="/" className="brand">ROOMSHIFT<span>®</span></Link><section className="auth-card"><span className="eyebrow">YOUR ROOMSHIFT ACCOUNT</span><h1>Come on in.</h1><p>Sign in to manage your plan and keep your designs together.</p><AuthForm/><Link className="text-link" href="/">Back to ROOMSHIFT</Link></section></main>;
}
