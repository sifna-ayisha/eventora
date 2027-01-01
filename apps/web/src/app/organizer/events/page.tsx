"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, LayoutGrid, List, MapPin, Pencil, Plus, Search, Ticket, Trash2 } from "lucide-react";
import { apiFetch, privateMediaUrl } from "@/lib/api";
import { EmptyPanel, ErrorPanel, LoadingPanel, PortalShell, StatusPill } from "@/components/portal-shell";

type EventRow = { _id: string; name: string; slug: string; description: string; shortDescription?: string; category: string; bannerUrl: string; thumbnailUrl?: string; startsAt: string; venue: string; city?: string; status: string; registrationCount: number; createdAt: string; visibility: string };
type EventResponse = { events: EventRow[]; pagination: { page: number; pages: number; total: number } };

export default function OrganizerEventsPage() {
  const [data, setData] = useState<EventResponse | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("startsAt");
  const [page, setPage] = useState(1);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    const query = new URLSearchParams({ page: String(page), limit: "12", sort });
    if (search.trim()) query.set("search", search.trim());
    if (status) query.set("status", status);
    if (category) query.set("category", category);
    try { setData(await apiFetch<EventResponse>(`/events?${query.toString()}`)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load events"); }
    finally { setLoading(false); }
  }, [page, search, status, category, sort]);
  useEffect(() => { const timer = window.setTimeout(() => void refresh(), search ? 180 : 0); return () => window.clearTimeout(timer); }, [refresh, search]);
  const categories = useMemo(() => [...new Set((data?.events || []).map((event) => event.category).filter(Boolean))], [data]);

  async function archiveEvent(eventId: string, eventName: string) {
    if (!window.confirm(`Archive "${eventName}"? It will no longer be listed publicly.`)) return;
    try {
      await apiFetch(`/events/${eventId}`, { method: "DELETE" });
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not archive event");
    }
  }

  return <PortalShell portal="organizer" title="Events" eyebrow="YOUR EVENT LINEUP">
    <div className="phase3-page-action-row"><p>Keep the details, tickets, and attendee journey in one place.</p><Link href="/organizer/events/create" className="phase3-button phase3-button-primary"><Plus size={15} /> Create event</Link></div>
    <div className="phase3-toolbar">
      <label className="phase3-search"><Search size={15} /><input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search events, venues, or URLs" /></label>
      <select className="phase3-select" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}><option value="">All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select>
      <select className="phase3-select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option><option value="PUBLISHED">Published</option><option value="DRAFT">Draft</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option><option value="ARCHIVED">Archived</option></select>
      <select className="phase3-select" value={sort} onChange={(e) => setSort(e.target.value)}><option value="startsAt">Event date</option><option value="createdAt">Recently created</option><option value="name">Name</option></select>
      <div className="phase3-view-toggle"><button className={view === "grid" ? "active" : ""} onClick={() => setView("grid")} aria-label="Grid view"><LayoutGrid size={15} /></button><button className={view === "list" ? "active" : ""} onClick={() => setView("list")} aria-label="List view"><List size={15} /></button></div>
    </div>
    {loading ? <LoadingPanel label="Loading events" /> : error ? <ErrorPanel message={error} retry={() => void refresh()} /> : data?.events.length ? <>
      {view === "grid" ? <div className="phase3-event-grid">{data.events.map((event) => <EventCard key={event._id} event={event} />)}</div> : <div className="phase3-table-wrap"><table className="phase3-table"><thead><tr><th>Event</th><th>Category</th><th>Date</th><th>Venue</th><th>Status</th><th>Registrations</th><th>Created</th><th>Actions</th></tr></thead><tbody>{data.events.map((event) => <tr key={event._id}><td className="phase3-table-name"><Link href={`/organizer/events/${event._id}`}>{event.name}</Link><small>/{event.slug}</small></td><td>{event.category}</td><td>{new Date(event.startsAt).toLocaleDateString()}</td><td>{event.venue || event.city || "Online"}</td><td><StatusPill status={event.status} /></td><td>{event.registrationCount.toLocaleString()}</td><td>{new Date(event.createdAt).toLocaleDateString()}</td><td><div style={{ display: "inline-flex", gap: 8, alignItems: "center" }}><Link href={`/organizer/events/${event._id}/edit`} aria-label={`Edit ${event.name}`} title="Edit event"><Pencil size={14} /></Link><button type="button" onClick={() => void archiveEvent(event._id, event.name)} disabled={event.status === "ARCHIVED"} aria-label={`Archive ${event.name}`} title="Archive event" style={{ background: "none", border: "none", cursor: event.status === "ARCHIVED" ? "not-allowed" : "pointer", color: "inherit", padding: 2 }}><Trash2 size={14} /></button><Link href={`/organizer/events/${event._id}`} aria-label="Open event" title="Open event"><ArrowUpRight size={15} /></Link></div></td></tr>)}</tbody></table></div>}
      <div className="phase3-pagination"><span>{data.pagination.total} event{data.pagination.total === 1 ? "" : "s"} · Page {data.pagination.page} of {Math.max(1, data.pagination.pages)}</span><div><button disabled={page <= 1} onClick={() => setPage((value) => value - 1)}><ChevronLeft size={15} /></button><button disabled={page >= data.pagination.pages} onClick={() => setPage((value) => value + 1)}><ChevronRight size={15} /></button></div></div>
    </> : <EmptyPanel title="Your event calendar starts here" description="Create a polished event page, set up tickets, and give your audience a place to register." action={<Link href="/organizer/events/create" className="phase3-button phase3-button-primary"><Plus size={15} /> Create your first event</Link>} />}
  </PortalShell>;
}

function EventCard({ event }: { event: EventRow }) {
  const image = event.thumbnailUrl || event.bannerUrl;
  const imageUrl = privateMediaUrl(image);
  return <Link href={`/organizer/events/${event._id}`} className="phase3-event-card">
    <div className="phase3-event-cover">{imageUrl ? <img crossOrigin="use-credentials" src={imageUrl} alt="" /> : <CalendarDays size={25} />}<span><StatusPill status={event.status} /></span></div>
    <div className="phase3-event-card-body"><span className="phase3-card-category">{event.category}</span><h3>{event.name}</h3><p>{event.shortDescription || event.description || "No event description yet."}</p><div className="phase3-event-card-meta"><span><CalendarDays size={13} /> {new Date(event.startsAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span><span><MapPin size={13} /> {event.venue || event.city || "Online"}</span></div><div className="phase3-event-card-foot"><span><Ticket size={13} /> {event.registrationCount} registrations</span><ArrowUpRight size={15} /></div></div>
  </Link>;
}
