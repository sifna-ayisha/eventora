"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";
import { ArrowLeft, ArrowRight, Ticket } from "lucide-react";
import { apiFetch } from "@/lib/api";

function SignupForm() {
  const router = useRouter();
  const search = useSearchParams();
  const next = search.get("next") || "/account";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await apiFetch("/auth/customers", {
        method: "POST",
        body: JSON.stringify({ name, email, phone, password }),
      });
      router.replace(
        next.startsWith("/") && !next.startsWith("//") ? next : "/account",
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Account could not be created",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-shell">
      <section className="auth-card">
        <Link className="auth-back" href="/">
          <ArrowLeft size={14} /> Back to events
        </Link>
        <Link className="public-brand auth-brand" href="/">
          <span className="public-brand-icon">
            <Ticket size={17} />
          </span>
          eventora<span>.</span>
        </Link>
        <p className="public-eyebrow">YOUR NEXT EXPERIENCE STARTS HERE</p>
        <h1>Create your account.</h1>
        <p className="auth-intro">
          One account for your registrations, digital passes, and event updates.
        </p>
        <form onSubmit={submit}>
          <label>
            Full name
            <input
              required
              minLength={2}
              maxLength={120}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
            />
          </label>
          <label>
            Email address
            <input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </label>
          <label>
            Mobile number
            <input
              required
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
            />
            <small className="input-hint">Include your country code. We’ll use this number for OTP sign-in.</small>
          </label>
          <label>
            Password
            <input
              required
              minLength={12}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 12 characters"
            />
            <small className="input-hint">
              Use at least 12 characters for account security.
            </small>
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="public-primary auth-submit" disabled={busy}>
            {busy ? "Creating account…" : "Create account"}
            <ArrowRight size={15} />
          </button>
        </form>
        <p className="auth-switch">
          Already have an account?{" "}
          <Link href={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link>
        </p>
      </section>
      <div className="auth-aside">
        <span>✳</span>
        <h2>
          Every moment
          <br />
          has a pass.
        </h2>
        <p>Keep your event plans and tickets close at hand.</p>
      </div>
    </main>
  );
}
export default function SignupPage() {
  return (
    <Suspense
      fallback={<div className="public-loading">Loading account setup…</div>}
    >
      <SignupForm />
    </Suspense>
  );
}
