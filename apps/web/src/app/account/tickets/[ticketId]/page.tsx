"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ArrowLeft, Download, MapPin, Ticket } from "lucide-react";
import { API_BASE, apiFetch, mediaUrl } from "@/lib/api";

type TicketDetails = {
  organizationName: string;
  organizationEmail: string;
  organizationPhone: string;
  eventName: string;
  eventBannerUrl: string;
  customerName: string;
  registrationCode: string;
  ticketNumber: string;
  ticketId: string;
  ticketCategory: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  venue: string;
};

function TicketPageInner() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const [ticket, setTicket] = useState<TicketDetails | null>(null);
  const [qr, setQr] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    apiFetch<{ ticket: TicketDetails; qrCodeDataUrl: string }>(
      `/customers/tickets/${encodeURIComponent(ticketId)}`,
    )
      .then((result) => {
        if (!active) return;
        setTicket(result.ticket);
        setQr(result.qrCodeDataUrl);
      })
      .catch((cause) => {
        if (active)
          setError(cause instanceof Error ? cause.message : "Ticket unavailable");
      });
    return () => {
      active = false;
    };
  }, [ticketId]);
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
          {ticket.eventBannerUrl && (
            <img
              className="digital-ticket-banner"
              src={mediaUrl(ticket.eventBannerUrl)}
              alt={`${ticket.eventName} banner`}
            />
          )}
          <p className="ticket-org">{ticket.organizationName}</p>
          <h2>{ticket.eventName}</h2>
          <div className="ticket-detail">
            <span>ATTENDEE</span>
            <b>{ticket.customerName}</b>
          </div>
          <div className="ticket-two-col">
            <div className="ticket-detail">
              <span>DATE &amp; TIME</span>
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
            <div className="ticket-detail">
              <span>TICKET NUMBER</span>
              <b>{ticket.ticketNumber}</b>
            </div>
          </div>
          <p className="ticket-contact">
            Event contact: {[ticket.organizationEmail, ticket.organizationPhone]
              .filter(Boolean)
              .join(" · ") || "Contact the organizer for help."}
          </p>
        </div>
        <div className="digital-ticket-qr">
          <div>
            <img src={qr} alt="Secure QR entry code" />
            <span>SHOW THIS CODE AT ENTRY</span>
          </div>
          <small>Ticket {ticket.ticketNumber}</small>
        </div>
      </article>
      <p className="ticket-security-note">
        Your QR code is a private entry credential. Keep it safe and don&apos;t
        share it.
      </p>
    </main>
  );
}

export default function TicketPage() {
  return (
    <Suspense fallback={<div className="public-loading">Loading your pass…</div>}>
      <TicketPageInner />
    </Suspense>
  );
}
