"use client";

import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Flame,
  Gauge,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

function safeReturnPath() {
  const candidate = new URLSearchParams(window.location.search).get("next");
  return candidate && candidate.startsWith("/") && !candidate.startsWith("//") ? candidate : "/app";
}

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
    });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error || "Login failed");
      setLoading(false);
      return;
    }
    router.replace(safeReturnPath());
    router.refresh();
  }

  return (
    <main className="auth-page">
      <section className="auth-story">
        <Link className="auth-brand" href="/">
          <span><Flame size={20} /></span><strong>ReachForge</strong>
        </Link>
        <div className="auth-story-copy">
          <span className="auth-eyebrow"><Sparkles size={14} /> Your outbound command center</span>
          <h1>One clear workspace for every conversation.</h1>
          <p>Pick up exactly where your team left off—with lead context, approved sequences, replies, and sender health all in sync.</p>
        </div>
        <div className="auth-preview">
          <div className="auth-preview-head"><span><BarChart3 size={16} /> Today&apos;s pipeline</span><em>Live workspace</em></div>
          <div className="auth-preview-metrics">
            <div><span>Qualified</span><strong>1,158</strong><small>+18.4%</small></div>
            <div><span>Reply rate</span><strong>9.8%</strong><small>+2.1%</small></div>
          </div>
          <div className="auth-health"><Gauge size={17} /><div><strong>Sender health is protected</strong><span>All safety checks are running</span></div><CheckCircle2 size={18} /></div>
        </div>
        <p className="auth-story-foot"><ShieldCheck size={15} /> Secure session · protected workspace · human-approved sends</p>
      </section>

      <section className="auth-form-side">
        <div className="auth-form-wrap">
          <Link className="auth-back" href="/"><ArrowLeft size={15} /> Back to home</Link>
          <div className="auth-mobile-brand"><span><Flame size={18} /></span><strong>ReachForge</strong></div>
          <div className="auth-title">
            <span className="auth-lock"><LockKeyhole size={19} /></span>
            <h2>Welcome back</h2>
            <p>Sign in to continue to your ReachForge workspace.</p>
          </div>
          <form onSubmit={submit}>
            <label>
              Work email
              <input name="email" type="email" autoComplete="username" placeholder="you@company.com" required autoFocus />
            </label>
            <label>
              <span>Password <small>Protected access</small></span>
              <input name="password" type="password" autoComplete="current-password" placeholder="Enter your password" required />
            </label>
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="auth-submit" disabled={loading}>
              {loading ? "Signing you in…" : <>Sign in to workspace <ArrowRight size={17} /></>}
            </button>
          </form>
          <div className="auth-security-note"><ShieldCheck size={17} /><p><strong>Your workspace is private.</strong><span>Campaign data and sender credentials are protected by secure sessions.</span></p></div>
          <p className="auth-help">Need access? Ask your ReachForge workspace administrator.</p>
        </div>
      </section>
    </main>
  );
}
