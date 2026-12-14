"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, AudioLines } from "lucide-react";
import { api, describe, json } from "@/lib/api";
import { Brand } from "./brand";

export function AuthForm({ registration = false }: { registration?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api(`/auth/${registration ? "register" : "login"}`, json("POST", data), false);
      router.replace("/studio");
      router.refresh();
    } catch (error) {
      setError(describe(error));
    } finally {
      setBusy(false);
    }
  }

  return <main className="auth-shell" id="main">
    <div className="auth-content">
      <Brand/>
      <div className="auth-form">
        <Link href="/" className="back-link"><ArrowLeft size={14}/> Back to home</Link>
        <h1>{registration ? "Create your workspace" : "Welcome back"}</h1>
        <p>{registration ? "Start dictating with your own vocabulary and writing preferences." : "Sign in to your VoiceFlow workspace."}</p>
        <form onSubmit={submit} className="form-stack">
          {registration && <label>Name<input required name="name" maxLength={80} autoComplete="name" placeholder="Your name"/></label>}
          <label>Email address<input required name="email" type="email" autoComplete="email" maxLength={254} placeholder="you@example.com"/></label>
          <label>Password<input required name="password" type="password" autoComplete={registration ? "new-password" : "current-password"} minLength={registration ? 10 : 1} maxLength={256} placeholder={registration ? "At least 10 characters" : "Your password"}/></label>
          {error && <p className="error-message" role="alert">{error}</p>}
          <button className="button primary" disabled={busy}>{busy ? "Please wait…" : registration ? "Create account" : "Sign in"}<ArrowRight size={17}/></button>
        </form>
        <p className="auth-switch">{registration ? "Already have an account? " : "New to VoiceFlow? "}<Link href={registration ? "/login" : "/register"}>{registration ? "Sign in" : "Create an account"}</Link></p>
      </div>
    </div>
    <aside className="auth-art"><div className="auth-art-copy"><AudioLines size={47}/><p>Your voice.<br/>Your words.<br/>Effortlessly.</p></div></aside>
  </main>;
}
