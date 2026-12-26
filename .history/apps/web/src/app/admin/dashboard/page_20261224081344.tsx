"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  CircleDollarSign,
  LayoutDashboard,
  LogOut,
  Settings,
  Ticket,
  Users,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

export default function AdminDashboard() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    apiFetch<any>("/platform/overview")
      .then(setData)
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : "Access denied");
        if (cause instanceof Error && cause.message.includes("Authentication"))
          window.location.assign("/admin/login");
      });
  }, []);
  async function logout() {
    await apiFetch("/auth/customers/logout", { method: "POST" }).catch(
      () => {},
    );
    window.location.assign("/admin/login");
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
          <Link href="/admin/subscriptions">
            <ChartNoAxesCombined size={16} />
            Subscriptions
          </Link>
          <Link href="/admin/audit">
            <ShieldIcon />
            Audit logs
          </Link>
          <Link href="/admin/settings">
            <Settings size={16} />
            Settings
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
            <p>SUPER ADMIN</p>
            <h1>Platform overview</h1>
          </div>
          <span className="role-status">
            <i />
            System operational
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
                <b>{metrics.organizations}</b>
              </article>
              <article>
                <span>
                  <Users size={17} />
                </span>
                <p>Registered users</p>
                <b>{metrics.users}</b>
              </article>
              <article>
                <span>
                  <CalendarDays size={17} />
                </span>
                <p>Platform events</p>
                <b>{metrics.events}</b>
              </article>
              <article>
                <span>
                  <Ticket size={17} />
                </span>
                <p>Registrations</p>
                <b>{metrics.registrations}</b>
              </article>
            </div>
            <section className="role-grid">
              <article className="role-panel">
                <div className="role-panel-head">
                  <div>
                    <h2>Recent organizations</h2>
                    <p>Latest workspaces on the platform</p>
                  </div>
                  <Link href="/admin/organizations">View all</Link>
                </div>
                {data.organizations.length ? (
                  <div className="role-list">
                    {data.organizations.map((org: any) => (
                      <div className="role-list-row" key={org._id}>
                        <div className="role-avatar">
                          {org.name.slice(0, 1)}
                        </div>
                        <div>
                          <b>{org.name}</b>
                          <span>/</span>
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
              <article className="role-panel">
                <div className="role-panel-head">
                  <div>
                    <h2>Platform configuration</h2>
                    <p>Integration readiness</p>
                  </div>
                </div>
                <div className="config-list">
                  <span>
                    <i
                      className={data.configuration.localUploads ? "ready" : ""}
                    />
                    Local uploads
                  </span>
                  <span>
                    <i className={data.configuration.email ? "ready" : ""} />
                    Email provider
                  </span>
                  <span>
                    <i className={data.configuration.whatsapp ? "ready" : ""} />
                    WhatsApp Cloud API
                  </span>
                  <span>
                    <i className={data.configuration.payments ? "ready" : ""} />
                    Payment gateway
                  </span>
                </div>
              </article>
            </section>
          </>
        )}
      </section>
    </main>
  );
}
function ShieldIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}
