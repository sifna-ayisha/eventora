"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, Building2, CalendarDays, Ticket, Users } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ErrorPanel, LoadingPanel, PortalShell, StatusPill } from "@/components/portal-shell";

type Overview = { metrics: { organizations: number; users: number; events: number; registrations: number }; organizations: Array<{ _id: string; name: string; slug: string; plan: string; status: string; createdAt: string }> };

export default function AdminDashboard() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try { setData(await apiFetch<Overview>("/platform/overview")); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load platform data"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void refresh(), 0); return () => window.clearTimeout(timer); }, [refresh]);

  return <PortalShell portal="admin" title="Platform overview" eyebrow="EVENTORA CONTROL ROOM">
    {loading ? <LoadingPanel label="Loading platform data" /> : error ? <ErrorPanel message={error} retry={() => { setLoading(true); setError(""); void refresh(); }} /> : data ? <>
      <section className="phase3-admin-welcome"><div><span>PLATFORM HEALTH</span><h2>One clear view of your event ecosystem.</h2><p>Live totals across organizations, events, attendees, and registrations.</p></div><Link href="/admin/organizations" className="phase3-button phase3-button-secondary">Manage organizations <ArrowUpRight size={14} /></Link></section>
      <div className="phase3-admin-metric-grid">
        <Metric icon={<Building2 size={16} />} label="Organizations" value={data.metrics.organizations} />
        <Metric icon={<CalendarDays size={16} />} label="Events" value={data.metrics.events} />
        <Metric icon={<Users size={16} />} label="Active users" value={data.metrics.users} />
        <Metric icon={<Ticket size={16} />} label="Registrations" value={data.metrics.registrations} />
      </div>
      <section className="phase3-panel phase3-list-panel phase3-admin-recent">
        <div className="phase3-panel-header"><div><h2>Recently added organizations</h2><p>New teams joining the platform</p></div><Link href="/admin/organizations">View all <ArrowUpRight size={13} /></Link></div>
        {data.organizations.length ? <div className="phase3-table-wrap phase3-table-embedded"><table className="phase3-table"><thead><tr><th>Organization</th><th>Plan</th><th>Status</th><th>Created</th><th /></tr></thead><tbody>{data.organizations.map((org) => <tr key={org._id}><td className="phase3-table-name"><Link href={`/admin/organizations/${org._id}`}>{org.name}</Link><small>{org.slug}</small></td><td>{org.plan}</td><td><StatusPill status={org.status} /></td><td>{new Date(org.createdAt).toLocaleDateString()}</td><td><Link href={`/admin/organizations/${org._id}`} aria-label={`Open ${org.name}`}><ArrowUpRight size={15} /></Link></td></tr>)}</tbody></table></div> : <div className="phase3-activity-empty">No organizations have joined yet.</div>}
      </section>
    </> : null}
  </PortalShell>;
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return <article className="phase3-metric"><span className="phase3-metric-label"><i>{icon}</i>{label}</span><b>{value.toLocaleString()}</b><small>Live platform total</small></article>;
}
