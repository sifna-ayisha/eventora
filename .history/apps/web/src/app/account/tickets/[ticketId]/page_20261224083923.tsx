"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { ArrowLeft, Download, MapPin, Ticket } from "lucide-react";
import { API_BASE, apiFetch } from "@/lib/api";

type TicketDetails = {
  organizationName: string;
  eventName: string;
  customerName: string;
  registrationCode: string;
  ticketId: string;
  ticketCategory: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  venue: string;
};
export default function TicketPageInner() {
  const [ticketId, setTicketId] = useState<string>("");
  const [ticket, setTicket] = useState<TicketDetails | null>(null);
  const [qr, setQr] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const path = window.location.pathname;
    const id = path.substring(path.lastIndexOf("/") + 1);
    setTicketId(id);
    apiFetch<{ ticket: TicketDetails; qrCodeDataUrl: string }>(
      `/customers/tickets/${encodeURIComponent(id)}`,
    )
      .then((result) => {
        setTicket(result.ticket);
        setQr(result.qrCodeDataUrl);
      })
      .catch((cause) =>
        setError(cause instanceof Error ? cause.message : "Ticket unavailable"),
      );
  }, []);
  if (error)
    return (
      <main className="ticket-page">
        <Link href="/account" className="back-link">
          <ArrowLeft size={14} /> My events
        </Link>
        <div className="public-error">
          <Ticket size={28} />
          <h1>Ticket unavailable</h1>
          <p>{error}</p>
        </div>
      </main>
    );
  if (!ticket) return <div className="public-loading">Loading your pass…</div>;
  const date = (value: string) =>
    new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: ticket.timeZone,
    }).format(new Date(value));
  return (
    <main className="ticket-page">
      <Link href="/account" className="back-link">
        <ArrowLeft size={14} /> My events
      </Link>
      <div className="ticket-view-heading">
        <div>
          <span className="public-eyebrow">YOUR DIGITAL PASS</span>
          <h1>Here&apos;s your ticket.</h1>
        </div>
        <a
          className="public-primary"
          href={`${API_BASE}/customers/tickets/${encodeURIComponent(ticketId)}/pdf`}
        >
          <Download size={15} /> Download PDF
        </a>
      </div>
      <article className="digital-ticket">
        <div className="digital-ticket-main">
          <p className="ticket-org">{ticket.organizationName}</p>
          <h2>{ticket.eventName}</h2>
          <div className="ticket-detail">
            <span>ATTENDEE</span>
            <b>{ticket.customerName}</b>
          </div>
          <div className="ticket-two-col">
            <div className="ticket-detail">
              <span>DATE & TIME</span>
              <b>{date(ticket.startsAt)}</b>
            </div>
            <div className="ticket-detail">
              <span>VENUE</span>
              <b>
                <MapPin size={13} /> {ticket.venue || "See event details"}
              </b>
            </div>
            <div className="ticket-detail">
              <span>PASS TYPE</span>
              <b>{ticket.ticketCategory}</b>
            </div>
            <div className="ticket-detail">
              <span>REGISTRATION ID</span>
              <b>{ticket.registrationCode}</b>
            </div>
          </div>
        </div>
        <div className="digital-ticket-qr">
          <div>
            <img src={qr} alt="Secure QR entry code" />
            <span>SHOW THIS CODE AT ENTRY</span>
          </div>
          <small>Ticket ID {ticket.ticketId.slice(-8).toUpperCase()}</small>
        </div>
      </article>
      <p className="ticket-security-note">
        Your QR code is a private entry credential. Keep it safe and don&apos;t
        share it.
      </p>
    </main>
  );
}

export function TicketPageSuspenseWrapper() {
  return (
    <Suspense fallback={<div className="public-loading">Loading ticket…</div>}>
      <TicketPageInner />
    </Suspense>
  );
}
