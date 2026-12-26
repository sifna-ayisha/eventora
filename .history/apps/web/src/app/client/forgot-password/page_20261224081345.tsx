"use client";
import { FormEvent, useState } from "react";
import Link from "next/link";
import { Ticket } from "lucide-react";
import { apiFetch } from "@/lib/api";
export default function ClientForgot() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    await apiFetch("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
    setSent(true);
  }
  return (
    <main className="portal-auth">
      <section className="portal-auth-card">
        <Link className="portal-brand" href="/">
          <span>
            <Ticket size={17} />
          </span>
          Eventora
        </Link>
        <h1 style={{ marginTop: 24 }}>Reset password</h1>
        {sent ? (
          <div className="role-empty" style={{ minHeight: 100 }}>
            If the account exists, reset instructions will be sent.
          </div>
        ) : (
          <form onSubmit={submit}>
            <label>
              Email address
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <button>Send reset link</button>
          </form>
        )}
        <Link className="portal-auth-link" href="/client/login">
          Back to sign in
        </Link>
      </section>
    </main>
  );
}
