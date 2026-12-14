"use client";
import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { api, describe, json } from "@/lib/api";

type BillingStatus = { sandbox: boolean; state: string; plan: string; daily_audio_seconds: number; has_billing_account: boolean };
type Invoice = { id: string; created: number; amount_paid: number; currency: string; status: string };

export function SubscriptionPanel() {
  const [status, setStatus] = useState<BillingStatus>();
  const [intervals, setIntervals] = useState<string[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([
      api<BillingStatus>("/subscriptions/status", options),
      api<{ intervals: string[] }>("/subscriptions/plans", options),
      api<Invoice[]>("/billing/invoices", options),
    ]).then(([state, plan, history]) => { setStatus(state); setIntervals(plan.intervals); setInvoices(history); })
      .catch(problem => { if (!controller.signal.aborted) setError(describe(problem)); });
    return () => controller.abort();
  }, []);

  async function open(interval?: string) {
    setBusy(true);
    setError("");
    try {
      const result = await api<{ url: string }>(interval ? "/subscriptions/checkout" : "/subscriptions/portal",
        interval ? json("POST", { interval }) : { method: "POST" });
      const url = new URL(result.url);
      if (url.protocol !== "https:" || !["checkout.stripe.com", "billing.stripe.com"].includes(url.host)) {
        throw new Error("The Stripe session URL is invalid.");
      }
      window.location.assign(url);
    } catch (problem) { setError(describe(problem)); setBusy(false); }
  }

  return <section><div className="workspace-heading"><div><h1>Subscription</h1><p>View your allowance and billing status.</p></div></div>
    <div className="studio-card settings-panel">
      <h2>{status?.plan === "pro" ? "Pro" : status ? "Free" : "Loading plan"}</h2>
      {status && <p>{status.daily_audio_seconds / 60} minutes of server dictation per UTC day · {status.state}</p>}
      {status?.sandbox ? <>
        <p className="notice">Stripe sandbox · Test payments only</p>
        <div className="settings-actions">
          {status.plan !== "pro" && intervals.map(interval => <button className="button primary" key={interval}
            disabled={busy} onClick={() => void open(interval)}>Test {interval} checkout <ArrowUpRight size={16}/></button>)}
          {status.has_billing_account && <button disabled={busy} className="button outline" onClick={() => void open()}>Open Stripe billing portal</button>}
        </div>
      </> : status && <p>Checkout is unavailable on this deployment.</p>}
    </div>
    {invoices.length > 0 && <div className="studio-card recent"><h2>Recent invoices</h2>
      {invoices.map(item => <article key={item.id}><span>{new Date(item.created * 1000).toLocaleDateString()} · {item.currency.toUpperCase()} minor units {item.amount_paid} · {item.status}</span></article>)}
    </div>}
    {error && <p role="alert" className="error-message">{error}</p>}
  </section>;
}

type Overview = { registered_accounts: number; active_accounts_30d: number; dictations_30d: number;
  audio_seconds_30d: number; words_30d: number; subscriptions: Record<string, number>; speech_provider: string };

export function AdminOverview() {
  const [data, setData] = useState<Overview>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api<Overview>("/admin/overview", { signal: controller.signal }).then(setData)
      .catch(problem => { if (!controller.signal.aborted) setError(describe(problem)); });
    return () => controller.abort();
  }, []);

  return <section className="interior wrap" id="main"><div className="section-intro">
    <span className="kicker">Administration</span><h1>Platform overview</h1>
    <p>Aggregate service usage and subscription state.</p>
    </div>
    {data ? <><div className="stats-grid">
      {[["Registered accounts", data.registered_accounts], ["Active accounts · 30 days", data.active_accounts_30d],
        ["Dictations · 30 days", data.dictations_30d], ["Words · 30 days", data.words_30d]].map(([label, value]) =>
        <article className="studio-card" key={label}><p>{label}</p><strong>{value.toLocaleString()}</strong></article>)}
      </div><div className="studio-card recent"><h2>Service</h2><p>Speech provider configuration: {data.speech_provider}. Recorded minutes in the last 30 days: {(data.audio_seconds_30d / 60).toFixed(1)}.</p>
        {Object.entries(data.subscriptions).map(([status, count]) => <p key={status}>{status} subscriptions: {count}</p>)}</div></>
      : error ? <p className="error-message" role="alert">{error}</p> : <p role="status">Loading platform overview…</p>}
    <div className="hero-actions"><Link href="/studio" className="button outline">Return to workspace</Link></div>
  </section>;
}
