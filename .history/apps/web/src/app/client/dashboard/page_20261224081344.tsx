"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Settings,
  Ticket,
  UserRound,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

export default function ClientDashboard() {
  const [profile, setProfile] = useState<any>(null);
  const [registrations, setRegistrations] = useState<any[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    Promise.all([
      apiFetch<any>("/auth/customers/me"),
      apiFetch<any>("/customers/registrations"),
    ])
      .then(([account, data]) => {
        setProfile(account.user);
        setRegistrations(data.registrations);
      })
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : "Access denied");
        if (cause instanceof Error && cause.message.includes("Authentication"))
          window.location.assign("/client/login");
      });
  }, []);
  async function logout() {
    await apiFetch("/auth/customers/logout", { method: "POST" }).catch(
      () => {},
    );
    window.location.assign("/client/login");
  }
  const upcoming = registrations.filter(
    (row) =>
      row.event &&
      new Date(row.event.startsAt) > new Date() &&
      row.status === "CONFIRMED",
  );
  const past = registrations.filter(
    (row) => row.event && new Date(row.event.startsAt) <= new Date(),
  );
  return (
    <main className="role-shell client-role">
      <aside className="role-sidebar">
        <Link className="role-brand" href="/">
          <span>
            <Ticket size={17} />
          </span>
          Eventora
        </Link>
        <nav>
          <Link className="active" href="/client/dashboard">
            <LayoutDashboard size={16} />
            Overview
          </Link>
          <Link href="/client/registrations">
            <CalendarDays size={16} />
            My registrations
          </Link>
          <Link href="/client/tickets">
            <Ticket size={16} />
            My tickets
          </Link>
          <Link href="/client/payments">
            <CreditCard size={16} />
            Payments
          </Link>
          <Link href="/client/profile">
            <UserRound size={16} />
            Profile settings
          </Link>
        </nav>
        <button onClick={logout}>
          <LogOut size={15} />
          Sign out
        </button>
      </aside>
      <section className="role-main">
        <header>
          <div>
            <p>ATTENDEE ACCOUNT</p>
            <h1>Hello, {profile?.name?.split(" ")[0] || "there"}</h1>
          </div>
          <span className="role-status">
            <i />
            Client account
          </span>
        </header>
        {error && <div className="role-error">{error}</div>}
        {!profile ? (
          <div className="role-loading">Loading your account…</div>
        ) : (
          <>
            <div className="role-kpis">
              <article>
                <span>
                  <CalendarDays size={17} />
                </span>
                <p>All registrations</p>
                <b>{registrations.length}</b>
              </article>
              <article>
                <span>
                  <Ticket size={17} />
                </span>
                <p>Upcoming</p>
                <b>{upcoming.length}</b>
              </article>
              <article>
                <span>
                  <UserRound size={17} />
                </span>
                <p>Past events</p>
                <b>{past.length}</b>
              </article>
              <article>
                <span>
                  <CreditCard size={17} />
                </span>
                <p>Payment history</p>
                <b>0</b>
              </article>
            </div>
            <section className="role-grid">
              <article className="role-panel client-events-panel">
                <div className="role-panel-head">
                  <div>
                    <h2>Upcoming events</h2>
                    <p>Your confirmed experiences</p>
                  </div>
                  <Link href="/client/registrations">View all</Link>
                </div>
                {upcoming.length ? (
                  <div className="role-list">
                    {upcoming.map((row) => (
                      <div className="role-list-row" key={row.id}>
                        <div className="role-avatar">
                          <CalendarDays size={15} />
                        </div>
                        <div>
                          <b>{row.event.name}</b>
                          <small>
                            {new Date(row.event.startsAt).toLocaleString()} ·{" "}
                            {row.event.venue || "Venue to be announced"}
                          </small>
                        </div>
                        {row.ticket && (
                          <Link href={`/account/tickets/${row.ticket.id}`}>
                            View pass
                          </Link>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="role-empty">No upcoming registrations.</div>
                )}
              </article>
              <article className="role-panel">
                <div className="role-panel-head">
                  <div>
                    <h2>Notifications</h2>
                    <p>Registration and ticket updates</p>
                  </div>
                </div>
                <div className="role-empty">No new notifications.</div>
              </article>
            </section>
          </>
        )}
      </section>
    </main>
  );
}
