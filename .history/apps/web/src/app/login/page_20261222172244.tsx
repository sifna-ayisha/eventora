"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";
import { ArrowLeft, ArrowRight, Ticket } from "lucide-react";
import { apiFetch } from "@/lib/api";

function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const next = search.get("next") || "/account";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await apiFetch("/auth/customers/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      router.replace(
        next.startsWith("/") && !next.startsWith("//") ? next : "/account",
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign in failed");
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
          makemypass<span>.</span>
        </Link>
        <p className="public-eyebrow">YOUR EVENTS, ALL TOGETHER</p>
        <h1>Welcome back.</h1>
        <p className="auth-intro">
          Sign in to find your tickets and upcoming experiences.
        </p>
        <form onSubmit={submit}>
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
            Password
            <input
              required
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
            />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="public-primary auth-submit" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
            <ArrowRight size={15} />
          </button>
        </form>
        <p className="auth-switch">
          New to MakeMyPass?{" "}
          <Link href={`/signup?next=${encodeURIComponent(next)}`}>
            Create an account
          </Link>
        </p>
      </section>
      <div className="auth-aside">
        <span>✳</span>
        <h2>
          Good events
          <br />
          stay with you.
        </h2>
        <p>Your passes and event memories, all in one place.</p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="public-loading">Loading sign in…</div>}>
      <LoginForm />
    </Suspense>
  );
}
