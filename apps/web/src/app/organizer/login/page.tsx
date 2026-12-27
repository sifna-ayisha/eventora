"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { ArrowRight, Building2, Ticket } from "lucide-react";
import { apiFetch } from "@/lib/api";

export default function OrganizerLoginPage() {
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
        body: JSON.stringify({ email, password, portal: "ORGANIZER" }),
      });
      window.location.assign("/organizer/dashboard");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign in failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="portal-auth portal-auth-organizer">
      <section className="portal-auth-card">
        <Link className="portal-brand" href="/">
          <span>
            <Ticket size={17} />
          </span>
          Eventora
        </Link>
        <div className="portal-auth-icon">
          <Building2 size={23} />
        </div>
        <p className="portal-kicker">ORGANIZATION WORKSPACE</p>
        <h1>Organizer portal</h1>
        <p>Manage events, teams, registrations and live operations.</p>
        <form onSubmit={submit}>
          <label>
            Work email
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@organization.com"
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
            {busy ? "Signing in…" : "Open organizer workspace"}
            <ArrowRight size={15} />
          </button>
        </form>
        <Link className="portal-auth-link" href="/organizer/forgot-password">
          Forgot password?
        </Link>
      </section>
    </main>
  );
}
