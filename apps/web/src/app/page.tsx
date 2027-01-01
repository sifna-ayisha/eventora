"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Calendar,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
  Zap,
} from "lucide-react";
import { apiFetch, mediaUrl } from "@/lib/api";
import {
  formatEventDateShort,
  formatEventPrice,
  type PublicEventItem,
  type PublicEventsResponse,
} from "@/lib/client-types";
import { ClientNavbar } from "@/components/client/ClientNavbar";
import { ClientFooter } from "@/components/client/ClientFooter";
import { EventCard } from "@/components/client/EventCard";
import { EventCardSkeleton } from "@/components/client/EventCardSkeleton";

const CATEGORIES = [
  { label: "Technology", value: "Technology" },
  { label: "Music & Arts", value: "Music" },
  { label: "Business", value: "Business" },
  { label: "Workshops", value: "Workshop" },
  { label: "Conferences", value: "Conference" },
  { label: "Sports & Fitness", value: "Sports" },
];

export default function HomePage() {
  const router = useRouter();
  const [events, setEvents] = useState<PublicEventItem[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState("");
  const [dateRange, setDateRange] = useState("");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [toast, setToast] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("eventora:favorites");
      if (saved) setFavorites(JSON.parse(saved) as string[]);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<PublicEventsResponse>("/events/public?limit=24&sort=upcoming")
      .then((res) => {
        if (!active) return;
        setEvents(res.events || []);
        setCities(res.facets?.cities || []);
      })
      .catch(() => {
        if (active) setEvents([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function toggleFavorite(eventId: string) {
    setFavorites((prev) => {
      const exists = prev.includes(eventId);
      const next = exists ? prev.filter((id) => id !== eventId) : [...prev, eventId];
      try {
        window.localStorage.setItem("eventora:favorites", JSON.stringify(next));
      } catch {
        // ignore
      }
      setToast(exists ? "Removed from saved events" : "Saved to favorites");
      window.setTimeout(() => setToast(""), 2200);
      return next;
    });
  }

  function handleHeroSearch(e: FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (location) params.set("location", location);
    if (dateRange) params.set("date", dateRange);
    router.push(`/explore${params.toString() ? `?${params.toString()}` : ""}`);
  }

  const featured = events[0];
  const trending = useMemo(
    () =>
      [...events]
        .sort((a, b) => (b.registrationCount || 0) - (a.registrationCount || 0))
        .slice(0, 6),
    [events],
  );
  const upcoming = useMemo(() => events.slice(0, 6), [events]);
  const freeEvents = useMemo(
    () =>
      events
        .filter((ev) => formatEventPrice(ev) === "Free")
        .slice(0, 3),
    [events],
  );

  return (
    <div className="ev-page">
      <ClientNavbar />

      {/* Hero Section */}
      <section
        style={{
          background:
            "radial-gradient(circle at 80% 20%, rgba(255, 104, 74, 0.18), transparent 45%), #171717",
          color: "#ffffff",
          padding: "56px 0 68px",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <div className="ev-container">
          <div
            style={{
              display: "grid",
              gridTemplateColumns: featured ? "1.2fr 0.8fr" : "1fr",
              gap: 36,
              alignItems: "center",
            }}
            className="ev-hero-grid"
          >
            <div>
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "6px 14px",
                  borderRadius: 999,
                  background: "rgba(217, 173, 104, 0.14)",
                  color: "#d9ad68",
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  marginBottom: 18,
                }}
              >
                <Sparkles size={13} />
                <span>Every event. Every pass. One platform.</span>
              </div>

              <h1
                style={{
                  fontSize: "clamp(34px, 5vw, 56px)",
                  lineHeight: 1.06,
                  fontWeight: 800,
                  letterSpacing: "-0.03em",
                  margin: "0 0 18px",
                }}
              >
                Find your next{" "}
                <span style={{ color: "#ff684a" }}>unforgettable</span>{" "}
                experience.
              </h1>

              <p
                style={{
                  fontSize: 17,
                  lineHeight: 1.6,
                  color: "#c5c0b8",
                  maxWidth: 560,
                  margin: "0 0 28px",
                }}
              >
                Discover extraordinary events, meet your people, and make every
                moment count.
              </p>

              {/* Search Bar */}
              <form
                onSubmit={handleHeroSearch}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 10,
                  background: "#222222",
                  padding: 10,
                  borderRadius: 18,
                  border: "1px solid rgba(255,255,255,0.12)",
                  maxWidth: 740,
                }}
              >
                <div
                  style={{
                    flex: "1.4 1 200px",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "0 12px",
                  }}
                >
                  <Search size={16} color="#9b9b9b" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search events, artists, or topics..."
                    style={{
                      width: "100%",
                      background: "transparent",
                      border: "none",
                      color: "#ffffff",
                      outline: "none",
                      fontSize: 14,
                    }}
                  />
                </div>

                <select
                  aria-label="Filter by location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  style={{
                    flex: "0.8 1 130px",
                    background: "#171717",
                    color: "#ffffff",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: 12,
                    padding: "10px 12px",
                    fontSize: 13,
                  }}
                >
                  <option value="">All locations</option>
                  {cities.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by date"
                  value={dateRange}
                  onChange={(e) => setDateRange(e.target.value)}
                  style={{
                    flex: "0.7 1 120px",
                    background: "#171717",
                    color: "#ffffff",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: 12,
                    padding: "10px 12px",
                    fontSize: 13,
                  }}
                >
                  <option value="">Any date</option>
                  <option value="today">Today</option>
                  <option value="week">This week</option>
                  <option value="month">This month</option>
                </select>

                <button type="submit" className="ev-btn ev-btn-coral">
                  <span>Explore Events</span>
                  <ArrowRight size={15} />
                </button>
              </form>
            </div>

            {featured && (
              <Link
                href={`/e/${featured.slug}`}
                style={{
                  display: "block",
                  background: "#222222",
                  borderRadius: 22,
                  overflow: "hidden",
                  border: "1px solid rgba(255,255,255,0.12)",
                  textDecoration: "none",
                  color: "#ffffff",
                }}
              >
                <div style={{ position: "relative", aspectRatio: "16 / 10", background: "#2b2b2b" }}>
                  {featured.bannerUrl || featured.thumbnailUrl ? (
                    <img
                      src={mediaUrl(featured.bannerUrl || featured.thumbnailUrl)}
                      alt={featured.name}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  ) : (
                    <div className="ev-card-fallback">
                      {featured.name.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <span
                    className="ev-badge ev-badge-coral"
                    style={{ position: "absolute", top: 14, left: 14 }}
                  >
                    Featured
                  </span>
                </div>
                <div style={{ padding: 20 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      color: "#d9ad68",
                      fontSize: 12,
                      fontWeight: 700,
                      marginBottom: 8,
                    }}
                  >
                    <Calendar size={13} />
                    <span>
                      {formatEventDateShort(featured.startsAt, featured.timeZone)}
                    </span>
                  </div>
                  <h2 style={{ margin: "0 0 8px", fontSize: 20, fontWeight: 800 }}>
                    {featured.name}
                  </h2>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      color: "#9b9b9b",
                      fontSize: 13,
                    }}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <MapPin size={13} />
                      {featured.city || featured.venue || "Online"}
                    </span>
                    <span style={{ color: "#ffffff", fontWeight: 800 }}>
                      {formatEventPrice(featured)}
                    </span>
                  </div>
                </div>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Browse by Category */}
      <section style={{ padding: "44px 0 12px" }}>
        <div className="ev-container">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              marginBottom: 18,
            }}
          >
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>
              Browse by category
            </h2>
            <Link
              href="/explore"
              style={{
                color: "#ff684a",
                fontWeight: 700,
                fontSize: 14,
                textDecoration: "none",
              }}
            >
              See all →
            </Link>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {CATEGORIES.map((cat) => (
              <Link
                key={cat.value}
                href={`/explore?category=${encodeURIComponent(cat.value)}`}
                className="ev-btn ev-btn-outline-light"
                style={{ background: "#ffffff" }}
              >
                {cat.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Trending This Week */}
      <section style={{ padding: "36px 0" }}>
        <div className="ev-container">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 20,
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>
                Trending This Week
              </h2>
              <p style={{ margin: "4px 0 0", color: "#66615c", fontSize: 14 }}>
                Most popular experiences people are booking right now.
              </p>
            </div>
            <Link href="/explore?sort=popular" className="ev-btn ev-btn-outline-light">
              See All
            </Link>
          </div>

          {loading ? (
            <div className="ev-grid-3">
              {[0, 1, 2].map((i) => (
                <EventCardSkeleton key={i} />
              ))}
            </div>
          ) : trending.length > 0 ? (
            <div className="ev-grid-3">
              {trending.map((event) => (
                <EventCard
                  key={event._id}
                  event={event}
                  isFavorite={favorites.includes(event._id)}
                  onToggleFavorite={toggleFavorite}
                />
              ))}
            </div>
          ) : (
            <div
              style={{
                background: "#ffffff",
                borderRadius: 20,
                padding: 40,
                textAlign: "center",
                border: "1px solid rgba(23,23,23,0.08)",
              }}
            >
              <Ticket size={28} color="#ff684a" />
              <h3 style={{ margin: "12px 0 6px" }}>No published events yet</h3>
              <p style={{ color: "#66615c", margin: 0 }}>
                Check back soon for upcoming experiences.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Upcoming Experiences */}
      {upcoming.length > 0 && (
        <section style={{ padding: "24px 0 36px" }}>
          <div className="ev-container">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 20,
              }}
            >
              <h2 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>
                Upcoming Experiences
              </h2>
              <Link href="/explore?sort=upcoming" className="ev-btn ev-btn-outline-light">
                See All
              </Link>
            </div>
            <div className="ev-grid-3">
              {upcoming.map((event) => (
                <EventCard
                  key={event._id}
                  event={event}
                  isFavorite={favorites.includes(event._id)}
                  onToggleFavorite={toggleFavorite}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Free Events */}
      {freeEvents.length > 0 && (
        <section style={{ padding: "24px 0 36px" }}>
          <div className="ev-container">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 20,
              }}
            >
              <h2 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>
                Free Events
              </h2>
              <Link href="/explore?price=free" className="ev-btn ev-btn-outline-light">
                See All
              </Link>
            </div>
            <div className="ev-grid-3">
              {freeEvents.map((event) => (
                <EventCard
                  key={event._id}
                  event={event}
                  isFavorite={favorites.includes(event._id)}
                  onToggleFavorite={toggleFavorite}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Popular Cities */}
      {cities.length > 0 && (
        <section style={{ padding: "24px 0 36px" }}>
          <div className="ev-container">
            <h2 style={{ margin: "0 0 18px", fontSize: 24, fontWeight: 800 }}>
              Popular Locations
            </h2>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              {cities.map((city) => (
                <Link
                  key={city}
                  href={`/explore?location=${encodeURIComponent(city)}`}
                  className="ev-btn ev-btn-outline-light"
                  style={{ background: "#ffffff" }}
                >
                  <MapPin size={14} color="#ff684a" />
                  <span>{city}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Why Eventora */}
      <section style={{ padding: "36px 0 12px" }}>
        <div className="ev-container">
          <div
            style={{
              background: "#171717",
              color: "#ffffff",
              borderRadius: 24,
              padding: "40px 32px",
            }}
          >
            <h2 style={{ margin: "0 0 24px", fontSize: 26, fontWeight: 800 }}>
              Why Eventora?
            </h2>
            <div className="ev-grid-3">
              <div style={{ background: "#222222", padding: 22, borderRadius: 16 }}>
                <Zap size={22} color="#ff684a" />
                <h3 style={{ margin: "12px 0 6px", fontSize: 17, fontWeight: 700 }}>
                  Instant Digital Passes
                </h3>
                <p style={{ margin: 0, color: "#9b9b9b", fontSize: 14, lineHeight: 1.55 }}>
                  Receive your encrypted QR pass and downloadable PDF ticket immediately after booking.
                </p>
              </div>
              <div style={{ background: "#222222", padding: 22, borderRadius: 16 }}>
                <ShieldCheck size={22} color="#d9ad68" />
                <h3 style={{ margin: "12px 0 6px", fontSize: 17, fontWeight: 700 }}>
                  Verified Organizers
                </h3>
                <p style={{ margin: 0, color: "#9b9b9b", fontSize: 14, lineHeight: 1.55 }}>
                  Every event is hosted by a verified organization with transparent pricing and policies.
                </p>
              </div>
              <div style={{ background: "#222222", padding: 22, borderRadius: 16 }}>
                <Ticket size={22} color="#ff684a" />
                <h3 style={{ margin: "12px 0 6px", fontSize: 17, fontWeight: 700 }}>
                  Seamless Check-In
                </h3>
                <p style={{ margin: 0, color: "#9b9b9b", fontSize: 14, lineHeight: 1.55 }}>
                  Skip the paper trail—scan your pass at the door in seconds from any device.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <ClientFooter />
      {toast && <div className="ev-toast">{toast}</div>}
    </div>
  );
}
