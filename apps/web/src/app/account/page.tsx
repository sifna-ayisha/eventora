"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Download,
  LogOut,
  MapPin,
  Ticket,
  UserRound,
} from "lucide-react";
import { API_BASE, apiFetch } from "@/lib/api";

type Customer = { id: string; name: string; email: string; phone?: string };
type TicketRow = { id: string; ticketNumber: string; categoryName: string; status: string } | null;
type Registration = {
  id: string;
  registrationCode: string;
  status: string;
  registeredAt: string;
  event: {
    name: string;
    slug: string;
    description: string;
    bannerUrl: string;
    startsAt: string;
    endsAt: string;
    timeZone: string;
    venue: string;
    status: string;
  } | null;
  ticket: TicketRow;
};
export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<Customer | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [tab, setTab] = useState<"events" | "profile">("events");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let mounted = true;
    Promise.all([
      apiFetch<{ user: Customer }>("/auth/customers/me"),
      apiFetch<{ registrations: Registration[] }>("/customers/registrations"),
    ])
      .then(([profile, data]) => {
        if (mounted) {
          setUser(profile.user);
          setName(profile.user.name);
          setPhone(profile.user.phone || "");
          setRegistrations(data.registrations);
        }
      })
      .catch(() => {
        if (mounted) router.replace("/login?next=%2Faccount");
      })
      .finally(() => {
        if (mounted) setBusy(false);
      });
    return () => {
      mounted = false;
    };
  }, [router]);
  async function logout() {
    await apiFetch("/auth/customers/logout", { method: "POST" });
    router.replace("/");
  }
  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setSaved(false);
    try {
      const result = await apiFetch<{ user: Customer }>("/auth/customers/me", {
        method: "PATCH",
        body: JSON.stringify({ name, phone }),
      });
      setUser(result.user);
      setPhone(result.user.phone || "");
      setSaved(true);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Profile could not be updated",
      );
    }
  }
  const upcoming = registrations.filter(
    (item) =>
      item.event &&
      new Date(item.event.startsAt) > new Date() &&
      item.status === "CONFIRMED",
  );
  if (busy)
    return (
      <div className="public-shell">
        <div className="public-loading">Loading your account…</div>
      </div>
    );
  return (
    <main className="account-shell">
      <header className="account-topbar">
        <Link className="public-brand" href="/">
          <span className="public-brand-icon">
            <Ticket size={17} />
          </span>
          eventora<span>.</span>
        </Link>
        <button className="account-logout" onClick={logout}>
          <LogOut size={15} /> Sign out
        </button>
      </header>
      <div className="account-layout">
        <aside className="account-sidebar">
          <span className="public-eyebrow">CUSTOMER ACCOUNT</span>
          <h1>Hello, {user?.name.split(" ")[0]}.</h1>
          <p>Your plans and passes, in one place.</p>
          <nav>
            <button
              className={tab === "events" ? "account-nav-active" : ""}
              onClick={() => setTab("events")}
            >
              <Ticket size={16} /> My events <span>{registrations.length}</span>
            </button>
            <button
              className={tab === "profile" ? "account-nav-active" : ""}
              onClick={() => setTab("profile")}
            >
              <UserRound size={16} /> My profile
            </button>
          </nav>
          <Link href="/" className="account-discover">
            Discover more events <ArrowRight size={15} />
          </Link>
        </aside>
        <section className="account-main">
          {tab === "events" ? (
            <>
              <div className="account-heading">
                <div>
                  <p className="public-eyebrow">YOUR MAKE MYPASS</p>
                  <h2>My events</h2>
                  <p>All the experiences you&apos;ve signed up for.</p>
                </div>
                <div className="upcoming-count">
                  <b>{upcoming.length.toString().padStart(2, "0")}</b>
                  <span>UPCOMING</span>
                </div>
              </div>
              {registrations.length === 0 ? (
                <div className="empty-account">
                  <span>
                    <CalendarDays size={22} />
                  </span>
                  <h3>Your next great event is out there.</h3>
                  <p>
                    Once you register, your event details and digital passes
                    will show up here.
                  </p>
                  <Link className="public-primary" href="/">
                    Explore events <ArrowRight size={15} />
                  </Link>
                </div>
              ) : (
                <div className="customer-events">
                  {registrations.map((item) => {
                    const event = item.event;
                    if (!event) return null;
                    const date = new Intl.DateTimeFormat("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                      timeZone: event.timeZone,
                    }).format(new Date(event.startsAt));
                    return (
                      <article className="customer-event-card" key={item.id}>
                        <div
                          className="customer-event-art"
                          style={
                            event.bannerUrl
                              ? {
                                  backgroundImage: `linear-gradient(180deg,#14112600,#14112655),url("${event.bannerUrl}")`,
                                }
                              : undefined
                          }
                        >
                          <span>{date}</span>
                        </div>
                        <div className="customer-event-content">
                          <div className="customer-event-heading">
                            <div>
                              <span
                                className={`registration-status ${item.status.toLowerCase()}`}
                              >
                                {item.status}
                              </span>
                              <h3>{event.name}</h3>
                            </div>
                            {item.ticket && (
                              <Link
                                className="ticket-chip"
                                href={`/account/tickets/${item.ticket.id}`}
                              >
                                <Ticket size={13} /> {item.ticket.ticketNumber || "View ticket"}
                              </Link>
                            )}
                          </div>
                          <div className="customer-event-meta">
                            <span>
                              <CalendarDays size={14} />
                              {date}
                            </span>
                            <span>
                              <MapPin size={14} />
                              {event.venue || "Venue to be announced"}
                            </span>
                          </div>
                          <div className="customer-event-footer">
                            <small>Registration {item.registrationCode}</small>
                            {item.ticket && (
                              <a
                                href={`${API_BASE}/customers/tickets/${item.ticket.id}/pdf`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <Download size={13} /> Download pass
                              </a>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="account-heading">
                <div>
                  <p className="public-eyebrow">ACCOUNT SETTINGS</p>
                  <h2>My profile</h2>
                  <p>Keep your customer details up to date.</p>
                </div>
              </div>
              <form className="profile-form" onSubmit={saveProfile}>
                <label>
                  Full name
                  <input
                    required
                    minLength={2}
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <label>
                  Email address
                  <input type="email" disabled value={user?.email ?? ""} />
                  <small>
                    Email address changes are not currently supported.
                  </small>
                </label>
                <label>
                  Mobile number
                  <input
                    type="tel"
                    autoComplete="tel"
                    inputMode="tel"
                    placeholder="+91 98765 43210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  <small>Include your country code to enable OTP sign-in.</small>
                </label>
                {error && <p className="form-error">{error}</p>}
                {saved && <p className="profile-saved">Profile updated.</p>}
                <button className="public-primary">
                  Save changes <ArrowRight size={15} />
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
