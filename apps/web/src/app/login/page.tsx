"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Ticket } from "lucide-react";
import { CustomerLoginForm } from "@/components/customer-login-form";

function LoginContent() {
  const search = useSearchParams();
  const nextPath = search.get("next") || "/account";
  return <main className="auth-shell">
    <section className="auth-card">
      <Link className="auth-back" href="/"><ArrowLeft size={14} /> Back to events</Link>
      <Link className="public-brand auth-brand" href="/"><span className="public-brand-icon"><Ticket size={17} /></span>eventora<span>.</span></Link>
      <p className="public-eyebrow">YOUR EVENTS, ALL TOGETHER</p>
      <h1>Welcome back.</h1>
      <p className="auth-intro">Sign in with a one-time code sent to your mobile number.</p>
      <CustomerLoginForm nextPath={nextPath} variant="public" />
      <p className="auth-switch">New to Eventora? <Link href={`/signup?next=${encodeURIComponent(nextPath)}`}>Create an account</Link></p>
    </section>
    <div className="auth-aside"><span>✳</span><h2>Good events<br />stay with you.</h2><p>Your passes and event memories, all in one place.</p></div>
  </main>;
}

export default function LoginPage() {
  return <Suspense fallback={<div className="public-loading">Loading sign in…</div>}><LoginContent /></Suspense>;
}
