"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ErrorPanel, LoadingPanel, PortalShell, StatusPill } from "@/components/portal-shell";

type EventRow = { _id: string; name: string; slug: string; status: string; visibility: string; startsAt: string; registrationCount: number; organizationId: { _id: string; name: string; slug: string } | null };
type Response = { events: EventRow[]; pagination: { page: number; pages: number; total: number } };

export default function AdminEventsPage() {
  return <Suspense fallback={<div className="phase3-loading">Loading platform events</div>}><AdminEventsContent /></Suspense>;
}

function AdminEventsContent() {
  const searchParams = useSearchParams();
  const organizationId = searchParams.get("organization") || "";
  const [data, setData] = useState<Response | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    const query = new URLSearchParams({ page: String(page), limit: "20" });
    if (organizationId) query.set("organization", organizationId);
    if (search.trim()) query.set("search", search.trim());
    if (status) query.set("status", status);
    try { setData(await apiFetch<Response>(`/platform/events?${query}`)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load events"); }
    finally { setLoading(false); }
  }, [organizationId, page, search, status]);
  useEffect(() => { const timer = window.setTimeout(() => void refresh(), 150); return () => window.clearTimeout(timer); }, [refresh]);

  return <PortalShell portal="admin" title="Events" eyebrow="PLATFORM DIRECTORY">
    {organizationId && <div className="phase3-notice">Showing events for {data?.events[0]?.organizationId?.name || "the selected organization"}. <Link href="/admin/events">Show all platform events</Link></div>}
    <div className="phase3-toolbar"><label className="phase3-search"><Search size={15} /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search events or slugs" /></label><select className="phase3-select" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option>{["PUBLISHED", "DRAFT", "COMPLETED", "CANCELLED", "ARCHIVED"].map((value) => <option key={value}>{value}</option>)}</select></div>
    {loading ? <LoadingPanel label="Loading platform events" /> : error ? <ErrorPanel message={error} retry={() => void refresh()} /> : data?.events.length ? <>
      <div className="phase3-table-wrap"><table className="phase3-table"><thead><tr><th>Event</th><th>Organization</th><th>Date</th><th>Status</th><th>Registrations</th><th>Customer link</th></tr></thead><tbody>{data.events.map((event) => <tr key={event._id}><td className="phase3-table-name"><Link href={`/admin/events/${event._id}`} style={{ fontWeight: 700, textDecoration: "underline" }}>{event.name}</Link><small>/{event.slug}</small></td><td>{event.organizationId ? <Link href={`/admin/organizations/${event.organizationId._id}`}>{event.organizationId.name}</Link> : "—"}</td><td>{new Date(event.startsAt).toLocaleDateString()}</td><td><StatusPill status={event.status} /></td><td>{event.registrationCount.toLocaleString()}</td><td>{event.status === "PUBLISHED" && event.visibility === "PUBLIC" ? <Link href={`/events/${event.slug}`} target="_blank">Open public event <ArrowUpRight size={13} /></Link> : <small>{event.status === "PUBLISHED" ? "Private event" : "Publish as public to share"}</small>}</td></tr>)}</tbody></table></div>
      <div className="phase3-pagination"><span>{data.pagination.total} events · Page {page} of {Math.max(1, data.pagination.pages)}</span><div><button disabled={page <= 1} onClick={() => setPage((value) => value - 1)}><ChevronLeft size={15} /></button><button disabled={page >= data.pagination.pages} onClick={() => setPage((value) => value + 1)}><ChevronRight size={15} /></button></div></div>
    </> : <div className="phase3-empty"><h3>No events found</h3><p>{organizationId ? "This organization has no events matching these filters." : "Platform events will appear here when organizations create them."}</p><Link href="/admin/organizations" className="phase3-button phase3-button-secondary">View organizations</Link></div>}
  </PortalShell>;
}
