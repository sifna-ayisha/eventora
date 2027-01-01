"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, CalendarDays, Copy, ExternalLink, MapPin, Pause, Pencil, Play, Trash2, Users, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ErrorPanel, LoadingPanel, PortalShell, StatusPill } from "@/components/portal-shell";

type Organization = { _id: string; name: string; slug: string; description: string; logoUrl: string; bannerUrl: string; email: string; phone: string; website: string; address: string; city: string; plan: string; status: string; createdAt: string };
type Detail = { organization: Organization; owner: { name: string; email: string } | null; events: Array<{ _id: string; name: string; slug: string; status: string; visibility: string; startsAt: string; registrationCount: number }>; users: number; eventCount: number; registrationCount: number; activity: Array<{ _id: string; action: string; createdAt: string; resourceType: string }> };

export function AdminOrganizationDetail({ id }: { id: string }) {
  const router = useRouter();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [copiedEvent, setCopiedEvent] = useState("");
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", email: "", phone: "", website: "", address: "", city: "", plan: "FREE" });

  const refresh = useCallback(async () => {
    try {
      const next = await apiFetch<Detail>(`/platform/organizations/${id}`);
      setData(next);
      setForm({
        name: next.organization.name || "",
        description: next.organization.description || "",
        email: next.organization.email || "",
        phone: next.organization.phone || "",
        website: next.organization.website || "",
        address: next.organization.address || "",
        city: next.organization.city || "",
        plan: next.organization.plan || "FREE",
      });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load organization"); }
  }, [id]);

  useEffect(() => { const timer = window.setTimeout(() => void refresh(), 0); return () => window.clearTimeout(timer); }, [refresh]);

  async function updateStatus(status: "ACTIVE" | "SUSPENDED") {
    if (!data) return;
    if (!window.confirm(`${status === "SUSPENDED" ? "Suspend" : "Restore access for"} ${data.organization.name}?`)) return;
    setBusy(true); setError(""); setNotice("");
    try { await apiFetch(`/platform/organizations/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }); setNotice(status === "SUSPENDED" ? "Organization suspended" : "Organization restored"); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update organization"); }
    finally { setBusy(false); }
  }

  async function saveChanges(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      await apiFetch(`/platform/organizations/${id}`, { method: "PATCH", body: JSON.stringify(form) });
      setEditing(false);
      setNotice("Organization updated");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save organization changes");
    } finally {
      setBusy(false);
    }
  }

  async function deleteOrganization() {
    if (!data) return;
    if (!window.confirm(`Permanently delete "${data.organization.name}" and its events? This cannot be undone.`)) return;
    setBusy(true); setError("");
    try {
      await apiFetch(`/platform/organizations/${id}`, { method: "DELETE" });
      router.push("/admin/organizations");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete organization");
      setBusy(false);
    }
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
      <div className="phase3-admin-detail-heading">
        <div>
          <span className="phase3-org-detail-avatar">{data.organization.name.slice(0, 1)}</span>
          <div><h2>{data.organization.name}</h2><p>/{data.organization.slug} · {data.organization.plan} plan</p></div>
          <StatusPill status={data.organization.status} />
        </div>
        <div className="phase3-detail-actions">
          <button type="button" className="phase3-button phase3-button-secondary" disabled={busy} onClick={() => setEditing((v) => !v)}>
            {editing ? <><X size={14} /> Cancel</> : <><Pencil size={14} /> Edit</>}
          </button>
          <button type="button" className={`phase3-button ${data.organization.status === "SUSPENDED" ? "phase3-button-primary" : "phase3-button-secondary"}`} disabled={busy || data.organization.status === "ARCHIVED"} onClick={() => void updateStatus(data.organization.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED")}>
            {data.organization.status === "SUSPENDED" ? <><Play size={14} /> Restore access</> : <><Pause size={14} /> Suspend</>}
          </button>
          <button type="button" className="phase3-button phase3-button-danger" disabled={busy} onClick={() => void deleteOrganization()}>
            <Trash2 size={14} /> Delete
          </button>
        </div>
      </div>
      {error && <div className="phase3-form-error">{error}</div>}
      {notice && <div className="phase3-notice" role="status">{notice}</div>}
      {editing && (
        <section className="phase3-panel" style={{ padding: 20, marginBottom: 20 }}>
          <div className="phase3-panel-header" style={{ marginBottom: 14 }}><h2>Edit organization</h2></div>
          <form onSubmit={saveChanges} style={{ display: "grid", gap: 14 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
              <label style={{ display: "grid", gap: 6, fontSize: 13 }}>Name<input className="phase3-input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
              <label style={{ display: "grid", gap: 6, fontSize: 13 }}>Plan
                <select className="phase3-select" value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })}>
                  <option value="FREE">FREE</option>
                  <option value="STARTER">STARTER</option>
                  <option value="PROFESSIONAL">PROFESSIONAL</option>
                  <option value="ENTERPRISE">ENTERPRISE</option>
                </select>
              </label>
              <label style={{ display: "grid", gap: 6, fontSize: 13 }}>Contact email<input className="phase3-input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
              <label style={{ display: "grid", gap: 6, fontSize: 13 }}>Phone<input className="phase3-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
              <label style={{ display: "grid", gap: 6, fontSize: 13 }}>City<input className="phase3-input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></label>
              <label style={{ display: "grid", gap: 6, fontSize: 13 }}>Website<input className="phase3-input" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></label>
            </div>
            <label style={{ display: "grid", gap: 6, fontSize: 13 }}>Address<input className="phase3-input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
            <label style={{ display: "grid", gap: 6, fontSize: 13 }}>Description<textarea className="phase3-input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button type="button" className="phase3-button phase3-button-secondary" onClick={() => setEditing(false)}>Cancel</button>
              <button type="submit" className="phase3-button phase3-button-primary" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
            </div>
          </form>
        </section>
      )}
      <div className="phase3-admin-metric-grid"><Metric label="Team members" value={data.users} icon={<Users size={15} />} /><Metric label="Events" value={data.eventCount} icon={<CalendarDays size={15} />} /><Metric label="Registrations" value={data.registrationCount} icon={<ArrowUpRight size={15} />} /><Metric label="Created" value={new Date(data.organization.createdAt).toLocaleDateString()} icon={<CalendarDays size={15} />} /></div>
      <div className="phase3-admin-detail-grid"><section className="phase3-panel phase3-list-panel"><div className="phase3-panel-header"><h2>Organization profile</h2></div><div className="phase3-admin-profile-lines"><div><b>Owner</b><span>{data.owner?.name || "No owner assigned"}</span><small>{data.owner?.email || ""}</small></div><div><b>Contact</b><span>{data.organization.email || "Not provided"}</span><small>{data.organization.phone || ""}</small></div><div><b>Location</b><span>{[data.organization.address, data.organization.city].filter(Boolean).join(", ") || "Not provided"}</span><small>{data.organization.website || ""}</small></div><div><b>Description</b><span>{data.organization.description || "No description added."}</span></div></div></section>
        <section className="phase3-panel phase3-list-panel"><div className="phase3-panel-header"><h2>Activity</h2><span>{data.activity.length} records</span></div>{data.activity.length ? data.activity.map((row) => <div className="phase3-activity-row" key={row._id}><i className="phase3-activity-mark" /><div><b>{row.action.replaceAll(".", " ")}</b><small>{row.resourceType} · {new Date(row.createdAt).toLocaleString()}</small></div></div>) : <div className="phase3-activity-empty">Activity will appear as the team uses Eventora.</div>}</section>
      </div>
      <section className="phase3-panel phase3-list-panel phase3-admin-events"><div className="phase3-panel-header"><h2>Organization events</h2><Link href={`/admin/events?organization=${data.organization._id}`}>View all {data.eventCount} events <ArrowUpRight size={14} /></Link></div>{data.events.length ? <div className="phase3-table-wrap phase3-table-embedded"><table className="phase3-table"><thead><tr><th>Event</th><th>Date</th><th>Status</th><th>Registrations</th><th>Customer link</th></tr></thead><tbody>{data.events.map((event) => { const isPublic = event.status === "PUBLISHED" && event.visibility === "PUBLIC"; return <tr key={event._id}><td className="phase3-table-name">{event.name}<small>/{event.slug}</small></td><td>{new Date(event.startsAt).toLocaleDateString()}</td><td><StatusPill status={event.status} /></td><td>{event.registrationCount}</td><td>{isPublic ? <span className="phase3-event-share-actions"><Link href={`/events/${event.slug}`} target="_blank" aria-label={`Open ${event.name} public page`}><ExternalLink size={14} /></Link><button type="button" onClick={() => void copyEventLink(event.slug)} aria-label={`Copy ${event.name} link`}><Copy size={14} />{copiedEvent === event.slug ? "Copied" : "Copy link"}</button></span> : <small>Publish as public to share</small>}</td></tr>; })}</tbody></table></div> : <div className="phase3-activity-empty"><MapPin size={16} /> No events have been created in this workspace.</div>}</section>
    </>}
  </PortalShell>;
}
function Metric({ label, value, icon }: { label: string; value: string | number; icon: React.ReactNode }) { return <article className="phase3-metric"><span className="phase3-metric-label"><i>{icon}</i>{label}</span><b>{typeof value === "number" ? value.toLocaleString() : value}</b><small>Current total</small></article>; }
