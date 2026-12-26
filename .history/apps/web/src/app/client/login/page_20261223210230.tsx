"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { ArrowRight, Ticket, UserRound } from "lucide-react";
import { apiFetch } from "@/lib/api";

export default function ClientLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await apiFetch("/auth/portal/login", {
        method: "POST",
        body: JSON.stringify({ email, password, portal: "CLIENT" }),
      });
      window.location.assign("/client/dashboard");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign in failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="portal-auth portal-auth-client">
      <section className="portal-auth-card">
        <Link className="portal-brand" href="/">
          <span>
            <Ticket size={17} />
          </span>
          Eventora
        </Link>
        <div className="portal-auth-icon">
          <UserRound size={23} />
        </div>
        <p className="portal-kicker">ATTENDEE ACCOUNT</p>
        <h1>Welcome back</h1>
        <p>Find registrations, digital passes and upcoming experiences.</p>
        <form onSubmit={submit}>
          <label>
            Email address
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••"
            />
          </label>
          {error && (
            <div className="portal-error" role="alert">
              {error}
            </div>
          )}
          <button disabled={busy}>
            {busy ? "Signing in…" : "View my events"}
            <ArrowRight size={15} />
          </button>
        </form>
        <div className="portal-auth-links">
          <Link href="/client/forgot-password">Forgot password?</Link>
          <Link href="/signup">Create account</Link>
        </div>
      </section>
    </main>
  );
}
