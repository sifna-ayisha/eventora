"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { ArrowRight, ShieldCheck, Ticket } from "lucide-react";
import { apiFetch } from "@/lib/api";

export default function AdminLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const session = await apiFetch<{ user: { role: string } }>(
        "/auth/portal/login",
        {
          method: "POST",
          body: JSON.stringify({ email, password, portal: "SUPER_ADMIN" }),
        },
      );
      if (session.user.role !== "SUPER_ADMIN")
        throw new Error("This account does not have Super Admin access");
      window.location.assign("/admin/dashboard");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign in failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="portal-auth portal-auth-admin">
      <section className="portal-auth-card">
        <Link className="portal-brand" href="/">
          <span>
            <Ticket size={17} />
          </span>
          Eventora
        </Link>
        <div className="portal-auth-icon">
          <ShieldCheck size={23} />
        </div>
        <p className="portal-kicker">PLATFORM CONTROL</p>
        <h1>Super Admin</h1>
        <p>
          Secure access to organizations, subscriptions and platform operations.
        </p>
        <form onSubmit={submit}>
          <label>
            Work email
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@eventora.com"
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
            {busy ? "Signing in…" : "Enter admin portal"}
            <ArrowRight size={15} />
          </button>
        </form>
      </section>
    </main>
  );
}
