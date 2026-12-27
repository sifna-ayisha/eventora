"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Ticket, UserRound } from "lucide-react";
import { CustomerLoginForm } from "@/components/customer-login-form";

function ClientLoginContent() {
  const search = useSearchParams();
  const nextPath = search.get("next") || "/client/dashboard";
  return <main className="portal-auth portal-auth-client">
    <section className="portal-auth-card">
      <Link className="portal-brand" href="/"><span><Ticket size={17} /></span>Eventora</Link>
      <div className="portal-auth-icon"><UserRound size={23} /></div>
      <p className="portal-kicker">ATTENDEE ACCOUNT</p>
      <h1>Welcome back</h1>
      <p>Sign in with a one-time code sent to your mobile number.</p>
      <CustomerLoginForm nextPath={nextPath} variant="portal" />
      <div className="portal-auth-links">
        <Link href="/client/forgot-password">Forgot password?</Link>
        <Link href="/signup">Create account</Link>
      </div>
    </section>
  </main>;
}

export default function ClientLoginPage() {
  return <Suspense fallback={<div className="phase3-loading">Loading sign in</div>}><ClientLoginContent /></Suspense>;
}
