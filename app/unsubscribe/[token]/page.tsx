"use client";

import { ShieldCheck } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";

export default function UnsubscribePage() {
  const params = useParams<{ token: string }>();
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  async function confirm() {
    setState("loading");
    const response = await fetch(`/api/unsubscribe/${encodeURIComponent(params.token)}`, { method: "POST" });
    setState(response.ok ? "done" : "error");
  }
  return <main className="login-page"><section className="login-card unsubscribe-card"><ShieldCheck size={34} /><h1>{state === "done" ? "You’re unsubscribed" : "Stop future outreach"}</h1><p>{state === "done" ? "This address is now permanently suppressed for this workspace. No further sequence messages will be sent." : "Confirm once to stop this sequence and permanently suppress your address."}</p>{state !== "done" && <button className="primary-button large" onClick={confirm} disabled={state === "loading"}>{state === "loading" ? "Processing…" : "Unsubscribe"}</button>}{state === "error" && <div className="form-error">The link is invalid or expired. Contact the sender directly to opt out.</div>}</section></main>;
}
