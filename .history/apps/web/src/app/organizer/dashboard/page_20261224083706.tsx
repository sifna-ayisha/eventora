"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import {
  CalendarDays,
  LayoutDashboard,
  Ticket,
  Users,
  Wallet,
} from "lucide-react";
type DashboardData = {
  workspace?: { name: string };
  metrics: {
    totalEvents: number;
    totalRegistrations: number;
    ticketsSold: number;
    checkInRate: number;
  };
  upcomingEvents: Array<{
    _id: string;
    name: string;
    startsAt: string;
    registrationCount: number;
    capacity?: number;
  }>;
  recentActivities: Array<{
    id: string;
    title: string;
    detail: string;
    occurredAt: string;
  }>;
};
export default function OrganizerDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [memberships, setMemberships] = useState<
    Array<{ organizationId: { _id: string; name: string } }>
  >([]);
  const [error, setError] = useState("");
  useEffect(() => {
    Promise.all([
      apiFetch<DashboardData>("/dashboard/summary"),
      apiFetch<{
        memberships: Array<{ organizationId: { _id: string; name: string } }>;
      }>("/auth/portal/session"),
    ])
      .then(([summary, session]) => {
        setData(summary);
        setMemberships(session.memberships || []);
      })
      .catch((cause) =>
        setError(cause instanceof Error ? cause.message : "Access denied"),
      );
  }, []);
  async function switchOrg(id: string) {
    await apiFetch("/auth/portal/switch-organization", {
      method: "POST",
      body: JSON.stringify({ organizationId: id }),
    });
    location.reload();
  }
  return (
    <main className="role-shell">
      <aside className="role-sidebar">
        <Link className="role-brand" href="/">
          <span>
            <Ticket size={17} />
          </span>
          Eventora
        </Link>
        {memberships.length > 0 && (
          <select
            className="org-switcher"
            onChange={(e) => void switchOrg(e.target.value)}
            aria-label="Switch organization"
          >
            {memberships.map((membership) => (
              <option
                key={membership.organizationId._id}
                value={membership.organizationId._id}
              >
                {membership.organizationId.name}
              </option>
            ))}
          </select>
        )}
        <nav>
          <Link className="active" href="/organizer/dashboard">
            <LayoutDashboard size={16} />
            Overview
          </Link>
          <Link href="/organizer/events">
            <CalendarDays size={16} />
            Events
          </Link>
          <Link href="/organizer/team">
            <Users size={16} />
            Team
          </Link>
          <Link href="/organizer/expenses">
            <Wallet size={16} />
            Expenses
          </Link>
        </nav>
      </aside>
      <section className="role-main">
        <header>
          <div>
            <p>ORGANIZER WORKSPACE</p>
            <h1>{data?.workspace?.name || "Organization overview"}</h1>
          </div>
        </header>
        {error && <div className="role-error">{error}</div>}
        {!data ? (
          <div className="role-loading">Loading organization data…</div>
        ) : (
          <>
            <div className="role-kpis">
              <article>
                <p>Total events</p>
                <b>{data.metrics.totalEvents}</b>
              </article>
              <article>
                <p>Registrations</p>
                <b>{data.metrics.totalRegistrations}</b>
              </article>
              <article>
                <p>Tickets sold</p>
                <b>{data.metrics.ticketsSold}</b>
              </article>
              <article>
                <p>Check-in rate</p>
                <b>{data.metrics.checkInRate}%</b>
              </article>
            </div>
            <section className="role-grid">
              <article className="role-panel">
                <div className="role-panel-head">
                  <h2>Upcoming events</h2>
                </div>
                {data.upcomingEvents.length ? (
                  <div className="role-list">
                    {data.upcomingEvents.map((event) => (
                      <div className="role-list-row" key={event._id}>
                        <div className="role-avatar">
                          <CalendarDays size={15} />
                        </div>
                        <div>
                          <b>{event.name}</b>
                          <small>
                            {new Date(event.startsAt).toLocaleString()}
                          </small>
                        </div>
                        <em>
                          {event.registrationCount}/{event.capacity || "∞"}
                        </em>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="role-empty">No upcoming events.</div>
                )}
              </article>
              <article className="role-panel">
                <div className="role-panel-head">
                  <h2>Recent activity</h2>
                </div>
                {data.recentActivities.length ? (
                  <div className="role-list">
                    {data.recentActivities.map((activity) => (
                      <div className="role-list-row" key={activity.id}>
                        <div>
                          <b>{activity.title}</b>
                          <small>{activity.detail}</small>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="role-empty">No recent activity.</div>
                )}
              </article>
            </section>
          </>
        )}
      </section>
    </main>
  );
}
