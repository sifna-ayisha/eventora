"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { apiFetch } from "@/lib/api";

type Props = { nextPath: string; variant: "portal" | "public" };

export function CustomerLoginForm({ nextPath, variant }: Props) {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [passwordMode, setPasswordMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const portal = variant === "portal";

  async function requestCode(event?: FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setError("");
    try {
      await apiFetch("/auth/customers/otp/request", {
        method: "POST",
        body: JSON.stringify({ phone }),
      });
      setStep("code");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send verification code");
    } finally { setBusy(false); }
  }

  async function verifyCode(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await apiFetch("/auth/customers/otp/verify", {
        method: "POST",
        body: JSON.stringify({ phone, code }),
      });
      router.replace(nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/account");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Verification failed");
    } finally { setBusy(false); }
  }

  async function passwordLogin(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await apiFetch("/auth/customers/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      router.replace(nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/account");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign in failed");
    } finally { setBusy(false); }
  }

  const inputMode = portal ? "portal-auth-input" : "";
  const submitClass = portal ? "" : "public-primary auth-submit";
  return <>
    {passwordMode ? <form onSubmit={(event) => void passwordLogin(event)}>
      <label>Email address<input className={inputMode} required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
      <label>Password<input className={inputMode} required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your password" /></label>
      {error && <div className={portal ? "portal-error" : "form-error"} role="alert">{error}</div>}
      <button className={submitClass} disabled={busy}>{busy ? "Signing in…" : "Sign in with password"}<ArrowRight size={15} /></button>
    </form> : step === "phone" ? <form onSubmit={(event) => void requestCode(event)}>
      <label>Mobile number<input className={inputMode} required type="tel" autoComplete="tel" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+91 98765 43210" /></label>
      {error && <div className={portal ? "portal-error" : "form-error"} role="alert">{error}</div>}
      <button className={submitClass} disabled={busy}>{busy ? "Sending code…" : "Send one-time code"}<ArrowRight size={15} /></button>
    </form> : <form onSubmit={(event) => void verifyCode(event)}>
      <p className={portal ? "portal-otp-copy" : "input-hint"}>Enter the six-digit code sent to {phone}.</p>
      <label>Verification code<input className={inputMode} required type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} placeholder="000000" /></label>
      {error && <div className={portal ? "portal-error" : "form-error"} role="alert">{error}</div>}
      <button className={submitClass} disabled={busy}>{busy ? "Verifying…" : "Verify and sign in"}<ArrowRight size={15} /></button>
      <button type="button" className={portal ? "portal-auth-text-button" : "auth-text-button"} disabled={busy} onClick={() => void requestCode()}>Resend code</button>
      <button type="button" className={portal ? "portal-auth-text-button" : "auth-text-button"} onClick={() => { setStep("phone"); setCode(""); setError(""); }}>Use a different mobile number</button>
    </form>}
    <button type="button" className={portal ? "portal-auth-text-button" : "auth-text-button"} onClick={() => { setPasswordMode((value) => !value); setError(""); }}>{passwordMode ? "Use mobile number and OTP" : "Use email and password"}</button>
  </>;
}
