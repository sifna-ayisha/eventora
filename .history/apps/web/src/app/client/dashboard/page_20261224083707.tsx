"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { CalendarDays, LayoutDashboard, Ticket, UserRound } from "lucide-react";
type Registration = {
  id: string;
  status: string;
  event: { name: string; startsAt: string; venue: string } | null;
  ticket: { id: string } | null;
};
export default function ClientDashboard() {
  const [profile, setProfile] = useState<{ name: string } | null>(null);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    Promise.all([
      apiFetch<{ user: { name: string } }>("/auth/customers/me"),
      apiFetch<{ registrations: Registration[] }>("/customers/registrations"),
    ])
      .then(([account, data]) => {
        setProfile(account.user);
        setRegistrations(data.registrations);
      })
      .catch((cause) =>
        setError(cause instanceof Error ? cause.message : "Access denied"),
      );
  }, []);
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
          <Link href="/client/profile">
            <UserRound size={16} />
            Profile
          </Link>
        </nav>
      </aside>
      <section className="role-main">
        <header>
          <div>
            <p>ATTENDEE ACCOUNT</p>
            <h1>Hello, {profile?.name?.split(" ")[0] || "there"}</h1>
          </div>
        </header>
        {error && <div className="role-error">{error}</div>}
        {!profile ? (
          <div className="role-loading">Loading your account…</div>
        ) : (
          <>
            <div className="role-kpis">
              <article>
                <p>Registrations</p>
                <b>{registrations.length}</b>
              </article>
              <article>
                <p>Upcoming</p>
                <b>{upcoming.length}</b>
              </article>
              <article>
                <p>Past events</p>
                <b>{past.length}</b>
              </article>
            </div>
            <section className="role-grid">
              <article className="role-panel">
                <div className="role-panel-head">
                  <h2>Upcoming events</h2>
                </div>
                {upcoming.length ? (
                  <div className="role-list">
                    {upcoming.map((row) => (
                      <div className="role-list-row" key={row.id}>
                        <div className="role-avatar">
                          <CalendarDays size={15} />
                        </div>
                        <div>
                          <b>{row.event?.name}</b>
                          <small>
                            {row.event?.venue || "Venue to be announced"}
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
            </section>
          </>
        )}
      </section>
    </main>
  );
}
