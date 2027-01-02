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
import { API_BASE, apiFetch, mediaUrl } from "@/lib/api";
import { ClientNavbar } from "@/components/client/ClientNavbar";
import { ClientFooter } from "@/components/client/ClientFooter";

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
  shortDescription?: string;
  eventType?: "PHYSICAL" | "VIRTUAL" | "HYBRID";
  bannerUrl: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  venue: string;
  address?: string;
  city?: string;
  meetingUrl?: string;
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
  terms?: string;
  cancellationPolicy?: string;
  speakers?: Array<{
    _id: string;
    name: string;
    role?: string;
    designation: string;
    organization: string;
    topics?: string[];
    biography: string;
    photoUrl: string;
    socialLinks?: { linkedin?: string; website?: string };
    sessionTitle: string;
  }>;
  program?: Array<{
    _id: string;
    title: string;
    category?: string;
    topic?: string;
    description: string;
    startsAt: string;
    endsAt: string;
    venue?: string;
    stage: string;
    status?: string;
    speakerIds?: Array<{ _id: string; name: string; designation?: string; photoUrl?: string }>;
  }>;
};
type IssuedTicket = {
  registration: { registrationCode: string };
  ticket: { id: string; ticketNumber: string; categoryName: string; qrCodeDataUrl: string };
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
  const [shareMessage, setShareMessage] = useState("");
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    const yearTimer = window.setTimeout(() => setYear(new Date().getFullYear()), 0);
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
      window.clearTimeout(yearTimer);
    };
  }, [eventSlug]);

  async function register() {
    if (!event) return;
    setError("");
    setSubmitting(true);
    try {
      const selectedCategory = event.ticketCategories.find(
        (category) => category._id === categoryId,
      );
      if (selectedCategory && selectedCategory.price > 0) {
        const orderRes = await apiFetch<{
          order: { gatewayOrderId: string; paymentSessionId: string; grossAmountPaise: number };
        }>("/payments/orders", {
          method: "POST",
          body: JSON.stringify({
            eventId: event._id,
            ticketCategoryId: selectedCategory._id,
            quantity: 1,
            termsAccepted: true,
          }),
        });
        setShareMessage(
          `Payment order created (${orderRes.order.gatewayOrderId}). Complete checkout to receive your ticket by email.`,
        );
        return;
      }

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
          router.push(`/login?next=${encodeURIComponent(`/events/${eventSlug}`)}`);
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
  async function shareEvent() {
    if (!event) return;
    const url = `${window.location.origin}/events/${eventSlug}`;
    try {
      if (navigator.share) await navigator.share({ title: event.name, text: event.shortDescription || event.name, url });
      else { await navigator.clipboard.writeText(url); setShareMessage("Event link copied."); }
    } catch { setShareMessage("Could not share this event."); }
  }

  return (
    <main className="public-shell">
      <ClientNavbar />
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
                ? "not available right now"
                : ticket.emailStatus === "DISABLED"
                  ? "not configured yet"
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
                  {ticket.organizationName} · {ticket.ticket.categoryName} · {ticket.ticket.ticketNumber}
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
                      backgroundImage: `linear-gradient(180deg,#1714190a,#171419a8),url("${mediaUrl(event.bannerUrl)}")`,
                      }
                    : undefined
                }
              >
                <span className="event-hero-category">{event.category}</span>
                {!event.bannerUrl && (
                  <div className="event-hero-monogram">
                    {event.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="event-host">
                <div className="host-avatar">
                  {event.organization?.logoUrl ? (
                    <img src={mediaUrl(event.organization.logoUrl)} alt="" />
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
                  {(event.description || event.shortDescription) && <p className="event-description">{event.description || event.shortDescription}</p>}
                  <div className="public-share-row"><button type="button" onClick={() => void shareEvent()}><ArrowRight size={13} /> Share event</button>{shareMessage && <small role="status">{shareMessage}</small>}</div>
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
                          <b>{event.venue || (event.eventType === "VIRTUAL" ? "Online event" : "Venue details to be announced")}</b>
                          <small>{[event.address, event.city].filter(Boolean).join(", ")}</small>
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
                            ? (event.registrationOpen ? "Registration is open" : "Registration is closed")
                            : `${event.remainingCapacity} places remaining`}
                        </b>
                        <small>
                          {event.registrationClosesAt
                            ? `Registration closes ${formatDate(event.registrationClosesAt)}`
                            : event.remainingCapacity === null ? "See ticket options below" : "While places last"}
                        </small>
                      </span>
                    </div>
                    <div>
                      <span className="event-detail-icon">
                        <Clock3 size={17} />
                      </span>
                      <span>
                        <b>Event start time</b>
                        <small>
                          {formatTime(event.startsAt)} doors open · times shown
                          in {event.timeZone}
                        </small>
                      </span>
                    </div>
                  </div>
                  {event.terms && <section className="public-event-policy"><h2>Terms and conditions</h2><p>{event.terms}</p></section>}
                  {event.cancellationPolicy && <section className="public-event-policy"><h2>Cancellation policy</h2><p>{event.cancellationPolicy}</p></section>}
                  {event.speakers?.length ? (
                    <section className="public-speakers">
                      <h2>Speakers &amp; Performers</h2>
                      <div>
                        {event.speakers.map((speaker) => (
                          <article key={speaker._id}>
                            <span>
                              {speaker.photoUrl ? (
                                <img src={mediaUrl(speaker.photoUrl)} alt={speaker.name} />
                              ) : (
                                speaker.name.slice(0, 1)
                              )}
                            </span>
                            {speaker.role && (
                              <small style={{ textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 600 }}>
                                {speaker.role.replace(/_/g, " ")}
                              </small>
                            )}
                            <b>{speaker.name}</b>
                            {speaker.designation && (
                              <small>
                                {speaker.designation}
                                {speaker.organization ? ` · ${speaker.organization}` : ""}
                              </small>
                            )}
                            {speaker.topics?.length ? (
                              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                                {speaker.topics.map((topic) => (
                                  <span
                                    key={topic}
                                    style={{
                                      fontSize: 11,
                                      padding: "2px 8px",
                                      borderRadius: 999,
                                      background: "rgba(124, 58, 237, 0.1)",
                                      color: "#5b21b6",
                                      width: "auto",
                                      height: "auto",
                                    }}
                                  >
                                    {topic}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                            {speaker.biography && <p>{speaker.biography}</p>}
                            {(speaker.socialLinks?.linkedin || speaker.socialLinks?.website) && (
                              <div style={{ display: "flex", gap: 10, marginTop: 8, fontSize: 12 }}>
                                {speaker.socialLinks?.linkedin && (
                                  <a href={speaker.socialLinks.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
                                )}
                                {speaker.socialLinks?.website && (
                                  <a href={speaker.socialLinks.website} target="_blank" rel="noreferrer">Website</a>
                                )}
                              </div>
                            )}
                          </article>
                        ))}
                      </div>
                    </section>
                  ) : null}
                  {event.program?.length ? (
                    <section className="public-program">
                      <h2>Program &amp; Schedule</h2>
                      {event.program.map((item) => (
                        <article key={item._id}>
                          <time>
                            {new Date(item.startsAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                            {" · "}
                            {formatTime(item.startsAt)} – {formatTime(item.endsAt)}
                          </time>
                          <div>
                            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                              <b>{item.title}</b>
                              {item.category && (
                                <span
                                  style={{
                                    fontSize: 11,
                                    padding: "2px 8px",
                                    borderRadius: 999,
                                    background: "rgba(15, 23, 42, 0.08)",
                                    color: "#334155",
                                    fontWeight: 600,
                                  }}
                                >
                                  {item.category.replace(/_/g, " ")}
                                </span>
                              )}
                            </div>
                            {[item.venue, item.stage].filter(Boolean).length > 0 && (
                              <small>{[item.venue, item.stage].filter(Boolean).join(" · ")}</small>
                            )}
                            {item.topic && <small style={{ display: "block", marginTop: 2 }}>Topic: {item.topic}</small>}
                            {item.description && <p>{item.description}</p>}
                            {item.speakerIds?.length ? (
                              <small style={{ display: "block", marginTop: 6, color: "#475569" }}>
                                Featuring: {item.speakerIds.map((s) => s.name).join(", ")}
                              </small>
                            ) : null}
                          </div>
                        </article>
                      ))}
                    </section>
                  ) : null}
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
                          {event.meetingUrl && event.eventType !== "PHYSICAL" && <a href={event.meetingUrl} target="_blank" rel="noreferrer">Online meeting details <ArrowRight size={12} /></a>}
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
                      href={`/signup?next=${encodeURIComponent(`/events/${eventSlug}`)}`}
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
      <ClientFooter />
    </main>
  );
}
