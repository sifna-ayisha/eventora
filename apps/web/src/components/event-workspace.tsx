"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowUpRight, CalendarDays, Check, Copy, ExternalLink, MapPin, Pencil, Settings2, Ticket, Users } from "lucide-react";
import { apiFetch, privateMediaUrl } from "@/lib/api";
import { ErrorPanel, LoadingPanel, StatusPill } from "@/components/portal-shell";
import { RegistrationManagement } from "@/components/registration-management";
import { SpeakerManagement } from "@/components/speaker-management";
import { OperationsManagement } from "@/components/operations-management";
import { CateringManagement } from "@/components/catering-management";
import { GuestManagement } from "@/components/guest-management";
import { ProgramManagement } from "@/components/program-management";

type EventDetails = {
  _id: string; name: string; slug: string; shortDescription?: string; description: string; category: string; eventType: string; visibility: string;
  bannerUrl: string; thumbnailUrl?: string; startsAt: string; endsAt: string; timeZone: string; venue: string; address?: string; city?: string; locationUrl: string;
  capacity?: number; registrationCount: number; ticketCategories: Array<{ name: string; price: number; capacity?: number; sold: number }>;
  status: string; registrationsEnabled: boolean;
};
type Response = { event: EventDetails };

export function EventWorkspace({ id, tab = "overview" }: { id: string; tab?: string }) {
  const router = useRouter();
  const [event, setEvent] = useState<EventDetails | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    try { setEvent((await apiFetch<Response>(`/events/${id}`)).event); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load the event"); }
    finally { setLoading(false); }
  }, [id]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);

  async function changeStatus(action: "publish" | "unpublish" | "archive") {
    if (action === "archive" && !window.confirm("Archive this event? It will no longer be listed publicly.")) return;
    setBusy(true); setNotice("");
    try {
      if (action === "archive") await apiFetch(`/events/${id}`, { method: "DELETE" });
      else await apiFetch(`/events/${id}/${action}`, { method: "POST" });
      setNotice(action === "publish" ? "Event published" : action === "unpublish" ? "Event moved to drafts" : "Event archived");
      await load(); router.refresh();
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Could not update the event"); }
    finally { setBusy(false); }
  }

  if (loading) return <LoadingPanel label="Loading event workspace" />;
  if (error || !event) return <ErrorPanel message={error || "Event not found"} retry={() => { setLoading(true); setError(""); void load(); }} />;
  const image = privateMediaUrl(event.bannerUrl);
  const publicUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/events/${event.slug}`;
  const registrationRatio = event.capacity ? Math.min(100, (event.registrationCount / event.capacity) * 100) : 0;

  return <>
    <Link className="phase3-back-link" href="/organizer/events"><ArrowLeft size={14} /> Back to events</Link>
    <section className="phase3-detail-hero">{image && <img crossOrigin="use-credentials" src={image} alt="" />}<div><StatusPill status={event.status} /><h2>{event.name}</h2><p>{event.shortDescription || `${event.category} · ${event.eventType.toLowerCase()} event`}</p></div>
      <div className="phase3-detail-actions"><Link className="phase3-button phase3-button-secondary" href={`/organizer/events/${id}/edit`}><Pencil size={14} /> Edit event</Link>{event.status === "PUBLISHED" ? <button className="phase3-button phase3-button-secondary" disabled={busy} onClick={() => void changeStatus("unpublish")}>Move to draft</button> : <button className="phase3-button phase3-button-primary" disabled={busy} onClick={() => void changeStatus("publish")}><Check size={14} /> Publish</button>}<button className="phase3-button phase3-button-secondary" disabled={busy || event.status === "ARCHIVED"} onClick={() => void changeStatus("archive")}>Archive</button></div>
    </section>
    <nav className="phase3-detail-tabs">{[["overview", "Overview", ""], ["schedule", "Program & Schedule", "/schedule"], ["registrations", "Registrations", "/registrations"], ["catering", "Menu & Catering", "/catering"], ["guests", "Guests", "/guests"], ["operations", "Operations", "/operations"], ["details", "Details", "/details"], ["settings", "Settings", "/settings"], ["team", "Team", "/team"]].map(([key, label, suffix]) => <Link key={key} className={tab === key ? "active" : ""} href={`/organizer/events/${id}${suffix}`}>{label}</Link>)}</nav>
    {notice && <div className="phase3-notice" role="status">{notice}</div>}
    {tab === "overview" && <>
      <div className="phase3-detail-stats"><Metric label="Registrations" value={event.registrationCount.toLocaleString()} /><Metric label="Capacity" value={event.capacity?.toLocaleString() || "Unlimited"} /><Metric label="Tickets" value={event.ticketCategories.length.toLocaleString()} /><Metric label="Registration" value={event.registrationsEnabled ? "Open" : "Closed"} /></div>
      {event.capacity && <section className="phase3-capacity-panel"><div><div><b>Capacity filled</b><span>{event.registrationCount} / {event.capacity}</span></div><div className="phase3-capacity-track"><i style={{ width: `${registrationRatio}%` }} /></div></div><Ticket size={20} /></section>}
      <div className="phase3-dashboard-grid phase3-event-overview-grid"><section className="phase3-panel phase3-detail-info"><div className="phase3-panel-header"><h2>Event details</h2><Link href={`/organizer/events/${id}/details`}>See all</Link></div><div className="phase3-detail-lines"><div><CalendarDays size={16} /><span><b>{new Date(event.startsAt).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" })}</b><small>Ends {new Date(event.endsAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} · {event.timeZone}</small></span></div><div><MapPin size={16} /><span><b>{event.venue || (event.eventType === "VIRTUAL" ? "Online event" : "Venue to be confirmed")}</b><small>{[event.address, event.city].filter(Boolean).join(", ")}</small></span></div><div><Users size={16} /><span><b>{event.visibility.toLowerCase()} event</b><small>{event.eventType.toLowerCase()} · {event.category}</small></span></div></div></section>
        <section className="phase3-panel phase3-public-url"><div className="phase3-panel-header"><h2>Public event page</h2><ExternalLink size={15} /></div><p>Share this link with your audience.</p><div className="phase3-copy-url"><span>{publicUrl}</span><button aria-label="Copy public link" onClick={() => void navigator.clipboard?.writeText(publicUrl)}><Copy size={14} /></button></div>{event.status === "PUBLISHED" && <Link className="phase3-button phase3-button-secondary" href={`/events/${event.slug}`} target="_blank">View public page <ArrowUpRight size={14} /></Link>}</section>
      </div>
      <section className="phase3-panel phase3-ticket-panel"><div className="phase3-panel-header"><div><h2>Ticket types</h2><p>Availability and registrations</p></div><Link href={`/organizer/events/${id}/settings`}><Settings2 size={14} /> Manage</Link></div>{event.ticketCategories.length ? <div className="phase3-table-wrap phase3-table-embedded"><table className="phase3-table"><thead><tr><th>Ticket</th><th>Price</th><th>Quantity</th><th>Claimed</th></tr></thead><tbody>{event.ticketCategories.map((ticket, index) => <tr key={index}><td className="phase3-table-name">{ticket.name}</td><td>{ticket.price === 0 ? "Free" : `$${ticket.price.toFixed(2)}`}</td><td>{ticket.capacity ?? "Unlimited"}</td><td>{ticket.sold}</td></tr>)}</tbody></table></div> : <p className="phase3-inline-empty">No ticket types added yet.</p>}</section>
    </>}
    {tab === "details" && <section className="phase3-panel phase3-details-copy"><h2>About this event</h2><p>{event.description || "No full description has been added yet."}</p><div className="phase3-detail-facts"><span><b>Category</b>{event.category}</span><span><b>Format</b>{event.eventType}</span><span><b>Visibility</b>{event.visibility}</span><span><b>Registration status</b>{event.registrationsEnabled ? "Open" : "Closed"}</span></div><Link className="phase3-button phase3-button-primary" href={`/organizer/events/${id}/edit`}><Pencil size={14} /> Edit details</Link></section>}
    {tab === "settings" && <section className="phase3-panel phase3-settings-panel"><div><h2>Event configuration</h2><p>Update this event’s tickets, registration, or visibility.</p></div><Link className="phase3-button phase3-button-primary" href={`/organizer/events/${id}/edit`}><Settings2 size={14} /> Open event editor</Link><div className="phase3-settings-danger"><div><b>Archive this event</b><small>Remove it from public discovery and stop new registrations.</small></div><button className="phase3-button phase3-button-danger" disabled={busy || event.status === "ARCHIVED"} onClick={() => void changeStatus("archive")}>Archive event</button></div></section>}
    {tab === "team" && <section className="phase3-panel phase3-details-copy"><h2>Event team</h2><p>Event team assignments can be managed from your organization’s team workspace. Team roles only receive access to assigned events.</p><Link className="phase3-button phase3-button-secondary" href="/organizer/team"><Users size={14} /> Open team workspace</Link></section>}
    {tab === "registrations" && <RegistrationManagement eventId={id} />}
    {tab === "speakers" && <SpeakerManagement eventId={id} />}
    {tab === "operations" && <OperationsManagement eventId={id} />}
    {tab === "catering" && <CateringManagement eventId={id} />}
    {tab === "guests" && <GuestManagement eventId={id} />}
    {tab === "schedule" && <ProgramManagement eventId={id} />}
  </>;
}

function Metric({ label, value }: { label: string; value: string }) { return <article className="phase3-detail-stat"><span>{label}</span><b>{value}</b></article>; }

