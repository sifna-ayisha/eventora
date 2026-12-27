"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, CalendarDays, Copy, ExternalLink, MapPin, Pause, Play, Users } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ErrorPanel, LoadingPanel, PortalShell, StatusPill } from "@/components/portal-shell";

type Organization = { _id: string; name: string; slug: string; description: string; logoUrl: string; bannerUrl: string; email: string; phone: string; website: string; address: string; city: string; plan: string; status: string; createdAt: string };
type Detail = { organization: Organization; owner: { name: string; email: string } | null; events: Array<{ _id: string; name: string; slug: string; status: string; visibility: string; startsAt: string; registrationCount: number }>; users: number; eventCount: number; registrationCount: number; activity: Array<{ _id: string; action: string; createdAt: string; resourceType: string }> };

export function AdminOrganizationDetail({ id }: { id: string }) {
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copiedEvent, setCopiedEvent] = useState("");
  const refresh = useCallback(async () => {
    try { setData(await apiFetch<Detail>(`/platform/organizations/${id}`)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load organization"); }
  }, [id]);
  useEffect(() => { const timer = window.setTimeout(() => void refresh(), 0); return () => window.clearTimeout(timer); }, [refresh]);
  async function updateStatus(status: "ACTIVE" | "SUSPENDED") {
    if (!data) return;
    if (!window.confirm(`${status === "SUSPENDED" ? "Suspend" : "Restore access for"} ${data.organization.name}?`)) return;
    setBusy(true); setError("");
    try { await apiFetch(`/platform/organizations/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update organization"); }
    finally { setBusy(false); }
  }
  async function copyEventLink(slug: string) {
    const link = `${window.location.origin}/events/${slug}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedEvent(slug);
      window.setTimeout(() => setCopiedEvent((current) => current === slug ? "" : current), 2200);
    } catch { setError("Could not copy the event link. Open the event and copy its URL from the address bar."); }
  }
  return <PortalShell portal="admin" title="Organization details" eyebrow="PLATFORM DIRECTORY">
    {!data ? error ? <ErrorPanel message={error} retry={() => { setError(""); void refresh(); }} /> : <LoadingPanel label="Loading organization details" /> : <>
      <Link className="phase3-back-link" href="/admin/organizations"><ArrowLeft size={14} /> Organization directory</Link>
      <div className="phase3-admin-detail-heading"><div><span className="phase3-org-detail-avatar">{data.organization.name.slice(0, 1)}</span><div><h2>{data.organization.name}</h2><p>/{data.organization.slug} · {data.organization.plan} plan</p></div><StatusPill status={data.organization.status} /></div><button className={`phase3-button ${data.organization.status === "SUSPENDED" ? "phase3-button-primary" : "phase3-button-danger"}`} disabled={busy || data.organization.status === "ARCHIVED"} onClick={() => void updateStatus(data.organization.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED")}>{data.organization.status === "SUSPENDED" ? <><Play size={14} /> Restore access</> : <><Pause size={14} /> Suspend organization</>}</button></div>
      {error && <div className="phase3-form-error">{error}</div>}
      <div className="phase3-admin-metric-grid"><Metric label="Team members" value={data.users} icon={<Users size={15} />} /><Metric label="Events" value={data.eventCount} icon={<CalendarDays size={15} />} /><Metric label="Registrations" value={data.registrationCount} icon={<ArrowUpRight size={15} />} /><Metric label="Created" value={new Date(data.organization.createdAt).toLocaleDateString()} icon={<CalendarDays size={15} />} /></div>
      <div className="phase3-admin-detail-grid"><section className="phase3-panel phase3-list-panel"><div className="phase3-panel-header"><h2>Organization profile</h2></div><div className="phase3-admin-profile-lines"><div><b>Owner</b><span>{data.owner?.name || "No owner assigned"}</span><small>{data.owner?.email || ""}</small></div><div><b>Contact</b><span>{data.organization.email || "Not provided"}</span><small>{data.organization.phone || ""}</small></div><div><b>Location</b><span>{[data.organization.address, data.organization.city].filter(Boolean).join(", ") || "Not provided"}</span><small>{data.organization.website || ""}</small></div><div><b>Description</b><span>{data.organization.description || "No description added."}</span></div></div></section>
        <section className="phase3-panel phase3-list-panel"><div className="phase3-panel-header"><h2>Activity</h2><span>{data.activity.length} records</span></div>{data.activity.length ? data.activity.map((row) => <div className="phase3-activity-row" key={row._id}><i className="phase3-activity-mark" /><div><b>{row.action.replaceAll(".", " ")}</b><small>{row.resourceType} · {new Date(row.createdAt).toLocaleString()}</small></div></div>) : <div className="phase3-activity-empty">Activity will appear as the team uses Eventora.</div>}</section>
      </div>
      <section className="phase3-panel phase3-list-panel phase3-admin-events"><div className="phase3-panel-header"><h2>Organization events</h2><Link href={`/admin/events?organization=${data.organization._id}`}>View all {data.eventCount} events <ArrowUpRight size={14} /></Link></div>{data.events.length ? <div className="phase3-table-wrap phase3-table-embedded"><table className="phase3-table"><thead><tr><th>Event</th><th>Date</th><th>Status</th><th>Registrations</th><th>Customer link</th></tr></thead><tbody>{data.events.map((event) => { const isPublic = event.status === "PUBLISHED" && event.visibility === "PUBLIC"; return <tr key={event._id}><td className="phase3-table-name">{event.name}<small>/{event.slug}</small></td><td>{new Date(event.startsAt).toLocaleDateString()}</td><td><StatusPill status={event.status} /></td><td>{event.registrationCount}</td><td>{isPublic ? <span className="phase3-event-share-actions"><Link href={`/events/${event.slug}`} target="_blank" aria-label={`Open ${event.name} public page`}><ExternalLink size={14} /></Link><button type="button" onClick={() => void copyEventLink(event.slug)} aria-label={`Copy ${event.name} link`}><Copy size={14} />{copiedEvent === event.slug ? "Copied" : "Copy link"}</button></span> : <small>Publish as public to share</small>}</td></tr>; })}</tbody></table></div> : <div className="phase3-activity-empty"><MapPin size={16} /> No events have been created in this workspace.</div>}</section>
    </>}
  </PortalShell>;
}
function Metric({ label, value, icon }: { label: string; value: string | number; icon: React.ReactNode }) { return <article className="phase3-metric"><span className="phase3-metric-label"><i>{icon}</i>{label}</span><b>{typeof value === "number" ? value.toLocaleString() : value}</b><small>Current total</small></article>; }
