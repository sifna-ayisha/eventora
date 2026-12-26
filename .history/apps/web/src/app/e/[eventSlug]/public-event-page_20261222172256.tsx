"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  MapPin,
  Ticket,
  Users,
} from "lucide-react";
import { API_BASE, apiFetch } from "@/lib/api";

type TicketCategory = {
  _id: string;
  name: string;
  price: number;
  capacity?: number;
  sold: number;
  remainingCapacity: number | null;
  available: boolean;
};
type RegistrationField = {
  key: string;
  label: string;
  type: "TEXT" | "EMAIL" | "PHONE" | "SELECT" | "CHECKBOX";
  required: boolean;
  options: string[];
};
type EventDetails = {
  _id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  bannerUrl: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  venue: string;
  locationUrl: string;
  capacity?: number;
  registrationCount: number;
  remainingCapacity: number | null;
  registrationOpen: boolean;
  registrationOpensAt?: string;
  registrationClosesAt?: string;
  organization: { name: string; logoUrl: string } | null;
  ticketCategories: TicketCategory[];
  registrationFields: RegistrationField[];
};
type IssuedTicket = {
  registration: { registrationCode: string };
  ticket: { id: string; categoryName: string; qrCodeDataUrl: string };
  event: { name: string };
  organizationName: string;
  emailStatus: string;
};

export default function PublicEventPage({ eventSlug }: { eventSlug: string }) {
  const [event, setEvent] = useState<EventDetails | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, string | boolean>>({});
  const [ticket, setTicket] = useState<IssuedTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    fetch(`${API_BASE}/events/public/${encodeURIComponent(eventSlug)}`, {
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(
            response.status === 404
              ? "This event could not be found."
              : "Could not load event details.",
          );
        return response.json() as Promise<{ event: EventDetails }>;
      })
      .then(({ event: data }) => {
        if (mounted) {
          setEvent(data);
          setCategoryId(
            data.ticketCategories.find((category) => category.available)?._id ??
              "",
          );
        }
      })
      .catch((cause: unknown) => {
        if (mounted)
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not load event details.",
          );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [eventSlug]);

  async function register() {
    if (!event) return;
    setError("");
    setSubmitting(true);
    try {
      const result = await apiFetch<IssuedTicket>(
        `/events/public/${encodeURIComponent(eventSlug)}/register`,
        {
          method: "POST",
          body: JSON.stringify({
            ...(categoryId ? { ticketCategoryId: categoryId } : {}),
            answers,
          }),
        },
      );
      setTicket(result);
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : "Registration could not be completed.";
      if (message.toLowerCase().includes("authentication"))
        router.push(`/login?next=${encodeURIComponent(`/e/${eventSlug}`)}`);
      else setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading)
    return (
      <div className="public-shell">
        <div className="public-loading">Loading event details…</div>
      </div>
    );
  if (error && !event)
    return (
      <div className="public-shell">
        <div className="public-error">
          <Ticket size={30} />
          <h1>Event unavailable</h1>
          <p>{error}</p>
          <Link href="/">Return home</Link>
        </div>
      </div>
    );
  if (!event) return null;
  const formatDate = (date: string) =>
    new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: event.timeZone,
    }).format(new Date(date));
  const formatTime = (date: string) =>
    new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: event.timeZone,
    }).format(new Date(date));

  return (
    <main className="public-shell">
      <header className="public-header">
        <Link className="public-brand" href="/">
          <span className="public-brand-icon">
            <Ticket size={17} />
          </span>
          makemypass<span>.</span>
        </Link>
        <nav>
          <Link href="/login">Sign in</Link>
          <Link className="public-header-cta" href="/signup">
            Create account <ArrowRight size={14} />
          </Link>
        </nav>
      </header>
      <div className="public-event-wrap">
        {ticket ? (
          <section className="registration-success">
            <span className="success-check">
              <CheckCircle2 size={26} />
            </span>
            <p className="public-eyebrow">REGISTRATION CONFIRMED</p>
            <h1>You&apos;re on the list.</h1>
            <p className="success-description">
              Your place at <strong>{ticket.event.name}</strong> is confirmed.
              Your ticket is ready and a confirmation email is{" "}
              {ticket.emailStatus === "FAILED"
                ? "pending retry"
                : ticket.emailStatus === "QUEUED"
                  ? "on its way"
                  : "sent"}
              .
            </p>
            <div className="issued-ticket">
              <div>
                <span>REGISTRATION ID</span>
                <strong>{ticket.registration.registrationCode}</strong>
                <small>
                  {ticket.organizationName} · {ticket.ticket.categoryName}
                </small>
              </div>
              <img
                src={ticket.ticket.qrCodeDataUrl}
                alt="Secure entry QR code"
              />
            </div>
            <div className="success-actions">
              <Link className="public-primary" href="/account">
                Go to my tickets <ArrowRight size={15} />
              </Link>
              <a
                className="public-secondary"
                href={`${API_BASE}/customers/tickets/${ticket.ticket.id}/pdf`}
                target="_blank"
                rel="noreferrer"
              >
                Download PDF
              </a>
            </div>
          </section>
        ) : (
          <>
            <Link className="back-link" href="/">
              <ArrowLeft size={14} /> Event details
            </Link>
            <section className="event-hero">
              <div
                className="event-hero-art"
                style={
                  event.bannerUrl
                    ? {
                        backgroundImage: `linear-gradient(180deg,#14112615,#14112694),url("${event.bannerUrl}")`,
                      }
                    : undefined
                }
              >
                <span className="event-hero-category">{event.category}</span>
                <div className="event-hero-monogram">
                  {event.name.slice(0, 1).toUpperCase()}
                </div>
              </div>
              <div className="event-host">
                <div className="host-avatar">
                  {event.organization?.logoUrl ? (
                    <img src={event.organization.logoUrl} alt="" />
                  ) : (
                    (event.organization?.name.slice(0, 1) ?? "M")
                  )}
                </div>
                <span>
                  Hosted by{" "}
                  <strong>
                    {event.organization?.name ?? "Event organizer"}
                  </strong>
                </span>
              </div>
              <div className="event-main-grid">
                <article className="event-main-copy">
                  <h1>{event.name}</h1>
                  <p className="event-description">
                    {event.description ||
                      "Join us for an unforgettable experience."}
                  </p>
                  <div className="event-detail-list">
                    <div>
                      <span className="event-detail-icon">
                        <CalendarDays size={17} />
                      </span>
                      <span>
                        <b>{formatDate(event.startsAt)}</b>
                        <small>
                          {formatTime(event.startsAt)} –{" "}
                          {formatTime(event.endsAt)} · {event.timeZone}
                        </small>
                      </span>
                    </div>
                    <div>
                      <span className="event-detail-icon">
                        <MapPin size={17} />
                      </span>
                      <span>
                        <b>{event.venue || "Venue details to be announced"}</b>
                        {event.locationUrl && (
                          <a
                            href={event.locationUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            View location ↗
                          </a>
                        )}
                      </span>
                    </div>
                    <div>
                      <span className="event-detail-icon">
                        <Users size={17} />
                      </span>
                      <span>
                        <b>
                          {event.remainingCapacity === null
                            ? "Limited places available"
                            : `${event.remainingCapacity} places remaining`}
                        </b>
                        <small>
                          {event.registrationClosesAt
                            ? `Registration closes ${formatDate(event.registrationClosesAt)}`
                            : "Registration available while places last"}
                        </small>
                      </span>
                    </div>
                    <div>
                      <span className="event-detail-icon">
                        <Clock3 size={17} />
                      </span>
                      <span>
                        <b>Event schedule</b>
                        <small>
                          {formatTime(event.startsAt)} doors open · times shown
                          in {event.timeZone}
                        </small>
                      </span>
                    </div>
                  </div>
                </article>
                <aside className="register-card">
                  <p className="register-card-eyebrow">SAVE YOUR SPOT</p>
                  <h2>Be part of it.</h2>
                  <p className="register-card-sub">
                    Choose your ticket and complete registration.
                  </p>
                  {event.ticketCategories.length > 0 && (
                    <div className="ticket-options">
                      {event.ticketCategories.map((category) => (
                        <label
                          key={category._id}
                          className={`ticket-option ${categoryId === category._id ? "ticket-option-selected" : ""} ${!category.available ? "ticket-option-soldout" : ""}`}
                        >
                          <input
                            type="radio"
                            name="ticket-category"
                            value={category._id}
                            checked={categoryId === category._id}
                            disabled={!category.available}
                            onChange={() => setCategoryId(category._id)}
                          />
                          <span>
                            <b>{category.name}</b>
                            <small>
                              {category.available &&
                              category.remainingCapacity !== null
                                ? `${category.remainingCapacity} left`
                                : !category.available
                                  ? "Sold out"
                                  : "Available"}
                            </small>
                          </span>
                          <strong>
                            {category.price === 0
                              ? "Free"
                              : new Intl.NumberFormat("en-US", {
                                  style: "currency",
                                  currency: "USD",
                                  maximumFractionDigits: 2,
                                }).format(category.price)}
                          </strong>
                        </label>
                      ))}
                    </div>
                  )}
                  {event.registrationFields.length > 0 && (
                    <div className="registration-fields">
                      <p>REGISTRATION DETAILS</p>
                      {event.registrationFields.map((field) => (
                        <label key={field.key}>
                          {field.label}
                          {field.type === "CHECKBOX" ? (
                            <input
                              type="checkbox"
                              checked={Boolean(answers[field.key])}
                              onChange={(e) =>
                                setAnswers({
                                  ...answers,
                                  [field.key]: e.target.checked,
                                })
                              }
                            />
                          ) : field.type === "SELECT" ? (
                            <select
                              required={field.required}
                              value={String(answers[field.key] ?? "")}
                              onChange={(e) =>
                                setAnswers({
                                  ...answers,
                                  [field.key]: e.target.value,
                                })
                              }
                            >
                              <option value="">Choose one</option>
                              {field.options.map((option) => (
                                <option key={option}>{option}</option>
                              ))}
                            </select>
                          ) : (
                            <input
                              required={field.required}
                              type={
                                field.type === "EMAIL"
                                  ? "email"
                                  : field.type === "PHONE"
                                    ? "tel"
                                    : "text"
                              }
                              value={String(answers[field.key] ?? "")}
                              onChange={(e) =>
                                setAnswers({
                                  ...answers,
                                  [field.key]: e.target.value,
                                })
                              }
                            />
                          )}
                        </label>
                      ))}
                    </div>
                  )}
                  {error && (
                    <p className="form-error" role="alert">
                      {error}
                    </p>
                  )}
                  {event.registrationOpen ? (
                    <button
                      className="public-primary register-button"
                      disabled={
                        submitting ||
                        (event.ticketCategories.length > 0 &&
                          !event.ticketCategories.some(
                            (category) =>
                              category._id === categoryId && category.available,
                          ))
                      }
                      onClick={register}
                    >
                      {submitting ? "Reserving your place…" : "Register now"}
                      <ArrowRight size={16} />
                    </button>
                  ) : (
                    <button className="public-primary register-button" disabled>
                      Registration is closed
                    </button>
                  )}
                  <p className="register-login-note">
                    You&apos;ll need a customer account.{" "}
                    <Link
                      href={`/signup?next=${encodeURIComponent(`/e/${eventSlug}`)}`}
                    >
                      Create one here
                    </Link>
                  </p>
                  <p className="secure-note">
                    <span>✓</span> Secure registration · Digital ticket included
                  </p>
                </aside>
              </div>
            </section>
          </>
        )}
      </div>
      <footer className="public-footer">
        <span>© {new Date().getFullYear()} MakeMyPass</span>
        <span>One Platform. Every Event. Every Pass. Every Experience.</span>
      </footer>
    </main>
  );
}
