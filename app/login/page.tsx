"use client";

import { Flame, ShieldCheck } from "lucide-react";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: form.get("email"), password: form.get("password") }) });
    const body = await response.json();
    if (!response.ok) { setError(body.error || "Login failed"); setLoading(false); return; }
    router.replace(new URLSearchParams(window.location.search).get("next") || "/"); router.refresh();
  }
  return <main className="login-page"><section className="login-card"><div className="login-brand"><span className="brand-mark"><Flame size={22} /></span><div><strong>ReachForge</strong><small>OUTBOUND OS</small></div></div><span className="hero-badge"><ShieldCheck size={14} /> Internal administration</span><h1>Sign in to your control centre</h1><p>Campaign operations, sender credentials, and lead data are protected by secure sessions.</p><form onSubmit={submit}><label>Email<input name="email" type="email" autoComplete="username" required /></label><label>Password<input name="password" type="password" autoComplete="current-password" required /></label>{error && <div className="form-error">{error}</div>}<button className="primary-button large" disabled={loading}>{loading ? "Signing in…" : "Sign in"}</button></form></section></main>;
}
