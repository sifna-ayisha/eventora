"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, ScanLine, Search, Users } from "lucide-react";
import { API_BASE, apiFetch } from "@/lib/api";
import { EmptyPanel, ErrorPanel, LoadingPanel, StatusPill } from "@/components/portal-shell";

type Registration = {
  id: string;
  name: string;
  email: string;
  registrationCode: string;
  status: string;
  registeredAt: string;
  checkedInAt: string | null;
  ticket: { id: string; ticketNumber: string; categoryName: string; status: string } | null;
};
type Response = {
  registrations: Registration[];
  pagination: { page: number; limit: number; total: number; pages: number };
  summary: { confirmed: number; cancelled: number; waitlisted: number; checkedIn: number; ticketsIssued: number; pendingCheckIns: number; checkInPercentage: number };
};

export function RegistrationManagement({ eventId }: { eventId: string }) {
  const [data, setData] = useState<Response | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [ticketStatus, setTicketStatus] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    setError("");
    const query = new URLSearchParams({ page: String(page), limit: "25" });
    if (search.trim()) query.set("search", search.trim());
    if (status) query.set("status", status);
    if (ticketStatus) query.set("ticketStatus", ticketStatus);
    try { setData(await apiFetch<Response>(`/events/${eventId}/registrations?${query}`)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load registrations"); }
    finally { setLoading(false); }
  }, [eventId, page, search, status, ticketStatus]);
  useEffect(() => { const timer = window.setTimeout(() => void refresh(), 0); return () => window.clearTimeout(timer); }, [refresh]);
  const exportQuery = new URLSearchParams();
  if (search.trim()) exportQuery.set("search", search.trim());
  if (status) exportQuery.set("status", status);
  if (ticketStatus) exportQuery.set("ticketStatus", ticketStatus);
  const exportUrl = `${API_BASE}/events/${eventId}/registrations/export.csv${exportQuery.size ? `?${exportQuery}` : ""}`;

  return <section className="phase3-registration-workspace">
    <div className="phase3-section-head"><div><h2>Attendee registrations</h2><p>Search registrants and download the current result set.</p></div><div className="phase3-registration-actions"><Link className="phase3-button phase3-button-secondary" href={`/check-in?eventId=${encodeURIComponent(eventId)}`}><ScanLine size={14} /> Open check-in</Link><a className="phase3-button phase3-button-secondary" href={exportUrl}><Download size={14} /> Export CSV</a></div></div>
    {data && <div className="phase3-registration-summary"><Metric label="Tickets issued" value={data.summary.ticketsIssued} /><Metric label="Confirmed" value={data.summary.confirmed} /><Metric label="Checked in" value={data.summary.checkedIn} /><Metric label="Pending check-in" value={data.summary.pendingCheckIns} /><Metric label="Check-in rate" value={`${data.summary.checkInPercentage}%`} /></div>}
    <div className="phase3-toolbar"><label className="phase3-search"><Search size={15} /><input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search attendee, email, or registration code" /></label><select className="phase3-select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All registration statuses</option><option value="CONFIRMED">Confirmed</option><option value="WAITLISTED">Waitlisted</option><option value="CANCELLED">Cancelled</option><option value="REFUNDED">Refunded</option></select><select className="phase3-select" value={ticketStatus} onChange={(e) => { setTicketStatus(e.target.value); setPage(1); }}><option value="">All ticket statuses</option><option value="VALID">Valid</option><option value="USED">Checked in</option><option value="REVOKED">Revoked</option></select></div>
    {loading ? <LoadingPanel label="Loading attendee registrations" /> : error ? <ErrorPanel message={error} retry={() => { setLoading(true); void refresh(); }} /> : data?.registrations.length ? <>
      <div className="phase3-table-wrap"><table className="phase3-table"><thead><tr><th>Attendee</th><th>Registration</th><th>Ticket number</th><th>Ticket status</th><th>Registration status</th><th>Registered</th><th>Check-in</th><th>Ticket PDF</th></tr></thead><tbody>{data.registrations.map((registration) => <tr key={registration.id}><td className="phase3-table-name"><span className="phase3-registration-person"><i>{registration.name.slice(0, 1)}</i><span>{registration.name}<small>{registration.email || "No email available"}</small></span></span></td><td>{registration.registrationCode}</td><td>{registration.ticket?.ticketNumber || "—"}<small>{registration.ticket?.categoryName || ""}</small></td><td>{registration.ticket ? <StatusPill status={registration.ticket.status} /> : "—"}</td><td><StatusPill status={registration.status} /></td><td>{new Date(registration.registeredAt).toLocaleString()}</td><td>{registration.checkedInAt ? new Date(registration.checkedInAt).toLocaleString() : "—"}</td><td>{registration.ticket ? <a href={`${API_BASE}/events/${eventId}/tickets/${registration.ticket.id}/pdf`} download={`eventora-${registration.ticket.ticketNumber}.pdf`}>Download</a> : "—"}</td></tr>)}</tbody></table></div>
      <div className="phase3-pagination"><span>{data.pagination.total} registrations · Page {data.pagination.page} of {Math.max(1, data.pagination.pages)}</span><div><button disabled={page <= 1} onClick={() => setPage((value) => value - 1)}><ChevronLeft size={15} /></button><button disabled={page >= data.pagination.pages} onClick={() => setPage((value) => value + 1)}><ChevronRight size={15} /></button></div></div>
    </> : <EmptyPanel title={search ? "No matching registrations" : "No registrations yet"} description={search ? "Try another attendee name, email, or registration code." : "Customer registrations for this event will appear here."} action={!search ? <span className="phase3-registration-empty-icon"><Users size={16} /> Registrations update as attendees sign up.</span> : undefined} />}
  </section>;
}

function Metric({ label, value }: { label: string; value: number | string }) { return <article className="phase3-registration-metric"><span>{label}</span><b>{typeof value === "number" ? value.toLocaleString() : value}</b></article>; }
