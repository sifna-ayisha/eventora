"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, Building2, CalendarDays, CircleDollarSign, Plus, Ticket, Users } from "lucide-react";
import { apiFetch, privateMediaUrl } from "@/lib/api";
import { EmptyPanel, ErrorPanel, LoadingPanel, PortalShell, StatusPill } from "@/components/portal-shell";

type DashboardData = {
  workspace: { name: string; slug: string; plan: string; logoUrl: string } | null;
  metrics: { totalEvents: number; publishedEvents: number; draftEvents: number; upcomingEvents: number; totalRegistrations: number; ticketsSold: number; checkedInAttendees: number; pendingCheckIns: number; checkInRate: number; totalExpensesMinor: number; revenueMinor: number };
  upcomingEvents: Array<{ _id: string; name: string; startsAt: string; registrationCount: number; capacity?: number; bannerUrl?: string; status: string }>;
  recentActivities: Array<{ id: string; title: string; detail: string; occurredAt: string }>;
};

export default function OrganizerDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const refresh = useCallback(async () => {
    try { setData(await apiFetch<DashboardData>("/dashboard/summary")); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load the dashboard"); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void refresh(), 0); return () => window.clearTimeout(timer); }, [refresh]);

  return <PortalShell portal="organizer" title="Overview" eyebrow="YOUR EVENT OPERATION">
    {busy ? <LoadingPanel label="Loading organization data" /> : error ? <ErrorPanel message={error} retry={() => { setBusy(true); setError(""); void refresh(); }} /> : data ? <>
      <section className="phase3-welcome-strip">
        <div><span>YOUR WORKSPACE</span><h2>{data.workspace?.name || "Organization overview"}</h2><p>Bring your next great gathering to life.</p></div>
        <div className="phase3-welcome-actions"><Link href="/organizer/settings" className="phase3-button phase3-button-secondary"><Building2 size={15} /> Organization profile</Link><Link href="/organizer/events/create" className="phase3-button phase3-button-primary"><Plus size={16} /> Create event</Link></div>
      </section>
      <div className="phase3-kpi-grid">
        <Kpi icon={<CalendarDays size={16} />} label="All events" value={data.metrics.totalEvents} note={`${data.metrics.upcomingEvents} coming up`} />
        <Kpi icon={<Ticket size={16} />} label="Published" value={data.metrics.publishedEvents} note={`${data.metrics.draftEvents} drafts`} />
        <Kpi icon={<Users size={16} />} label="Confirmed registrations" value={data.metrics.totalRegistrations} note={`${data.metrics.ticketsSold} tickets issued`} />
        <Kpi icon={<CircleDollarSign size={16} />} label="Checked in" value={data.metrics.checkedInAttendees} note={`${data.metrics.pendingCheckIns} tickets pending · ${data.metrics.checkInRate}% rate`} />
      </div>
      <div className="phase3-dashboard-grid">
        <section className="phase3-panel phase3-list-panel">
          <div className="phase3-panel-header"><h2>Upcoming events</h2><Link href="/organizer/events">All events <ArrowUpRight size={13} /></Link></div>
          {data.upcomingEvents.length ? data.upcomingEvents.map((event) => <Link href={`/organizer/events/${event._id}`} className="phase3-event-row" key={event._id}>
            <span className="phase3-event-art">{event.bannerUrl ? <img crossOrigin="use-credentials" src={privateMediaUrl(event.bannerUrl)} alt="" /> : <CalendarDays size={18} />}</span>
            <span className="phase3-event-info"><b>{event.name}</b><small>{new Date(event.startsAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</small></span>
            <span className="phase3-event-meta"><StatusPill status={event.status} /><small>{event.registrationCount}{event.capacity ? ` / ${event.capacity}` : ""} registrations</small></span>
          </Link>) : <EmptyPanel title="No upcoming events" description="Create an event to start building your next audience." action={<Link href="/organizer/events/create" className="phase3-button phase3-button-primary"><Plus size={15} /> Create your first event</Link>} />}
        </section>
        <section className="phase3-panel phase3-list-panel">
          <div className="phase3-panel-header"><h2>Recent activity</h2><span className="phase3-live-label"><i /> LIVE</span></div>
          {data.recentActivities.length ? data.recentActivities.map((item) => <div className="phase3-activity-row" key={item.id}><i className="phase3-activity-mark" /><div><b>{item.title}</b><small>{item.detail}<br />{new Date(item.occurredAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</small></div></div>) : <div className="phase3-activity-empty">Your organization’s activity will appear here.</div>}
        </section>
      </div>
    </> : null}
  </PortalShell>;
}

function Kpi({ icon, label, value, note }: { icon: React.ReactNode; label: string; value: string | number; note: string }) {
  return <article className="phase3-kpi"><div className="phase3-kpi-head"><span>{label}</span><span className="phase3-kpi-icon">{icon}</span></div><strong>{value}</strong><small>{note}</small></article>;
}
