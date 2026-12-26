"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import {
  Building2,
  Ticket,
  Users,
  CalendarDays,
  LayoutDashboard,
  LogOut,
} from "lucide-react";
type PlatformData = {
  metrics: {
    organizations: number;
    users: number;
    events: number;
    registrations: number;
  };
  organizations: Array<{
    name: string;
    slug: string;
    plan: string;
    status: string;
  }>;
};
export default function AdminDashboard() {
  const [data, setData] = useState<PlatformData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    apiFetch<PlatformData>("/platform/overview")
      .then(setData)
      .catch((cause) =>
        setError(cause instanceof Error ? cause.message : "Access denied"),
      );
  }, []);
  return (
    <main className="role-shell">
      <aside className="role-sidebar">
        <Link className="role-brand" href="/">
          <span>
            <Ticket size={17} />
          </span>
          Eventora
        </Link>
        <nav>
          <Link className="active" href="/admin/dashboard">
            <LayoutDashboard size={16} />
            Overview
          </Link>
          <Link href="/admin/organizations">
            <Building2 size={16} />
            Organizations
          </Link>
          <Link href="/admin/users">
            <Users size={16} />
            Users
          </Link>
        </nav>
      </aside>
      <section className="role-main">
        <header>
          <div>
            <p>SUPER ADMIN</p>
            <h1>Platform overview</h1>
          </div>
          <span className="role-status">
            <i />
            Live platform
          </span>
        </header>
        {error && <div className="role-error">{error}</div>}
        {!data ? (
          <div className="role-loading">Loading platform data…</div>
        ) : (
          <>
            <div className="role-kpis">
              <article>
                <span>
                  <Building2 size={17} />
                </span>
                <p>Organizations</p>
                <b>{data.metrics.organizations}</b>
              </article>
              <article>
                <span>
                  <Users size={17} />
                </span>
                <p>Users</p>
                <b>{data.metrics.users}</b>
              </article>
              <article>
                <span>
                  <CalendarDays size={17} />
                </span>
                <p>Events</p>
                <b>{data.metrics.events}</b>
              </article>
              <article>
                <span>
                  <Ticket size={17} />
                </span>
                <p>Registrations</p>
                <b>{data.metrics.registrations}</b>
              </article>
            </div>
            <section className="role-grid">
              <article className="role-panel">
                <div className="role-panel-head">
                  <div>
                    <h2>Organizations</h2>
                    <p>Tenant workspaces</p>
                  </div>
                </div>
                {data.organizations.length ? (
                  <div className="role-list">
                    {data.organizations.map((org) => (
                      <div className="role-list-row" key={org.slug}>
                        <div className="role-avatar">
                          {org.name.slice(0, 1)}
                        </div>
                        <div>
                          <b>{org.name}</b>
                          <small>{org.slug}</small>
                        </div>
                        <em>{org.plan}</em>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="role-empty">
                    No organizations created yet.
                  </div>
                )}
              </article>
            </section>
          </>
        )}
      </section>
    </main>
  );
}
