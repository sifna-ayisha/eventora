"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Settings,
  Ticket,
  Users,
  Wallet,
  Activity,
  MessageSquare,
  ScanLine,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

export default function OrganizerDashboard() {
  const [data, setData] = useState<any>(null);
  const [memberships, setMemberships] = useState<any[]>([]);
  const [error, setError] = useState("");

  async function load() {
    try {
      const [summary, session] = await Promise.all([
        apiFetch<any>("/dashboard/summary"),
        apiFetch<any>("/auth/portal/session"),
      ]);
      setData(summary);
      setMemberships(session.memberships || []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Access denied");
      if (cause instanceof Error && cause.message.includes("Authentication"))
        window.location.assign("/organizer/login");
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function switchOrg(id: string) {
    try {
      await apiFetch("/auth/portal/switch-organization", {
        method: "POST",
        body: JSON.stringify({ organizationId: id }),
      });
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not switch organization",
      );
    }
  }

  async function logout() {
    await apiFetch("/auth/customers/logout", { method: "POST" }).catch(
      () => {},
    );
    window.location.assign("/organizer/login");
  }

  const metrics = data?.metrics;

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
            defaultValue={data?.workspace?._id || ""}
            onChange={(e) => switchOrg(e.target.value)}
            aria-label="Switch organization"
          >
            <option value="" disabled>
              Switch organization
            </option>
            {memberships.map((membership) => {
              const org = membership.organizationId;
              return (
                <option key={String(org._id)} value={String(org._id)}>
                  {org.name}
                </option>
              );
            })}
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
          <Link href="/organizer/tasks">
            <ClipboardList size={16} />
            Tasks & quests
          </Link>
          <Link href="/organizer/expenses">
            <Wallet size={16} />
            Expenses
          </Link>
          <Link href="/organizer/program">
            <Activity size={16} />
            Program
          </Link>
          <Link href="/organizer/speakers">
            <Users size={16} />
            Speakers
          </Link>
          <Link href="/organizer/check-in">
            <ScanLine size={16} />
            Check-in
          </Link>
          <Link href="/organizer/reports">
            <Activity size={16} />
            Reports
          </Link>
          <Link href="/organizer/notifications">
            <MessageSquare size={16} />
            Notifications
          </Link>
          <Link href="/organizer/settings">
            <Settings size={16} />
            Organization settings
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
            <p>ORGANIZER WORKSPACE</p>
            <h1>{data?.workspace?.name || "Organization overview"}</h1>
          </div>
          <span className="role-status">
            <i />
            Live workspace
          </span>
        </header>
        {error && <div className="role-error">{error}</div>}
        {!data ? (
          <div className="role-loading">Loading organization data…</div>
        ) : (
          <>
            <div className="role-kpis">
              <article>
                <span>
                  <CalendarDays size={17} />
                </span>
                <p>Total events</p>
                <b>{metrics.totalEvents}</b>
              </article>
              <article>
                <span>
                  <Users size={17} />
                </span>
                <p>Registrations</p>
                <b>{metrics.totalRegistrations}</b>
              </article>
              <article>
                <span>
                  <Ticket size={17} />
                </span>
                <p>Tickets sold</p>
                <b>{metrics.ticketsSold}</b>
              </article>
              <article>
                <span>
                  <Wallet size={17} />
                </span>
                <p>Check-in rate</p>
                <b>{metrics.checkInRate}%</b>
              </article>
            </div>
            <section className="role-grid">
              <article className="role-panel">
                <div className="role-panel-head">
                  <div>
                    <h2>Upcoming events</h2>
                    <p>Next published events</p>
                  </div>
                  <Link href="/organizer/events">Manage</Link>
                </div>
                {data.upcomingEvents.length ? (
                  <div className="role-list">
                    {data.upcomingEvents.map((event: any) => (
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
                  <div className="role-empty">No upcoming events yet.</div>
                )}
              </article>
              <article className="role-panel">
                <div className="role-panel-head">
                  <div>
                    <h2>Recent activity</h2>
                    <p>Latest registrations and check-ins</p>
                  </div>
                </div>
                {data.recentActivities.length ? (
                  <div className="role-list">
                    {data.recentActivities.map((activity: any) => (
                      <div className="role-list-row" key={activity.id}>
                        <div className="role-avatar">
                          {activity.type === "check-in" ? "✓" : "+"}
                        </div>
                        <div>
                          <b>{activity.title}</b>
                          <small>{activity.detail}</small>
                        </div>
                        <em>
                          {new Date(activity.occurredAt).toLocaleDateString()}
                        </em>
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
