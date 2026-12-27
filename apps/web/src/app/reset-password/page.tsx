"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Ticket } from "lucide-react";
import { apiFetch } from "@/lib/api";
function Reset() {
  const search = useSearchParams();
  const token = search.get("token") || "";
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await apiFetch("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      });
      setDone(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Reset failed");
    }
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
        <h1 style={{ marginTop: 24 }}>Choose a new password</h1>
        {done ? (
          <div className="role-empty" style={{ minHeight: 100 }}>
            Password reset successfully.{" "}
            <Link href="/organizer/login">Sign in</Link>
          </div>
        ) : (
          <form onSubmit={submit}>
            <label>
              New password
              <input
                required
                minLength={12}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {error && <div className="portal-error">{error}</div>}
            <button disabled={!token}>Reset password</button>
          </form>
        )}
      </section>
    </main>
  );
}
export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="role-loading">Loading reset…</div>}>
      <Reset />
    </Suspense>
  );
}
