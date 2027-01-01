"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, Ticket } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { PublicEventItem, PublicEventsResponse } from "@/lib/client-types";
import { ClientNavbar } from "@/components/client/ClientNavbar";
import { ClientFooter } from "@/components/client/ClientFooter";
import { EventCard } from "@/components/client/EventCard";
import { EventCardSkeleton } from "@/components/client/EventCardSkeleton";

function ExploreContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [q, setQ] = useState(searchParams.get("q") || "");
  const [category, setCategory] = useState(searchParams.get("category") || "ALL");
  const [location, setLocation] = useState(searchParams.get("location") || "ALL");
  const [price, setPrice] = useState(searchParams.get("price") || "");
  const [date, setDate] = useState(searchParams.get("date") || "");
  const [sort, setSort] = useState(searchParams.get("sort") || "upcoming");
  const [page, setPage] = useState(Number(searchParams.get("page")) || 1);

  const [events, setEvents] = useState<PublicEventItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [favorites, setFavorites] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("eventora:favorites");
      if (saved) setFavorites(JSON.parse(saved) as string[]);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (category && category !== "ALL") params.set("category", category);
    if (location && location !== "ALL") params.set("location", location);
    if (price) params.set("price", price);
    if (date) params.set("date", date);
    if (sort) params.set("sort", sort);
    params.set("page", String(page));
    params.set("limit", "12");

    let active = true;
    setLoading(true);
    setError("");

    apiFetch<PublicEventsResponse>(`/events/public?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setEvents(res.events || []);
        setTotal(res.total || 0);
        setTotalPages(res.totalPages || 1);
        if (res.facets?.categories) setCategories(res.facets.categories);
        if (res.facets?.cities) setCities(res.facets.cities);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load events.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [q, category, location, price, date, sort, page]);

  function updateUrl(next: Record<string, string | number>) {
    const params = new URLSearchParams();
    const merged = { q, category, location, price, date, sort, page, ...next };
    if (String(merged.q).trim()) params.set("q", String(merged.q).trim());
    if (merged.category && merged.category !== "ALL") params.set("category", String(merged.category));
    if (merged.location && merged.location !== "ALL") params.set("location", String(merged.location));
    if (merged.price) params.set("price", String(merged.price));
    if (merged.date) params.set("date", String(merged.date));
    if (merged.sort && merged.sort !== "upcoming") params.set("sort", String(merged.sort));
    if (Number(merged.page) > 1) params.set("page", String(merged.page));
    router.replace(`/explore${params.toString() ? `?${params.toString()}` : ""}`, {
      scroll: false,
    });
  }

  function toggleFavorite(eventId: string) {
    setFavorites((prev) => {
      const next = prev.includes(eventId)
        ? prev.filter((id) => id !== eventId)
        : [...prev, eventId];
      try {
        window.localStorage.setItem("eventora:favorites", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  function resetFilters() {
    setQ("");
    setCategory("ALL");
    setLocation("ALL");
    setPrice("");
    setDate("");
    setSort("upcoming");
    setPage(1);
    router.replace("/explore", { scroll: false });
  }

  return (
    <div className="ev-page">
      <ClientNavbar />

      <section
        style={{
          background: "#171717",
          color: "#ffffff",
          padding: "44px 0 36px",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <div className="ev-container">
          <h1 style={{ margin: "0 0 8px", fontSize: "clamp(28px, 4vw, 42px)", fontWeight: 800 }}>
            Explore Events
          </h1>
          <p style={{ margin: "0 0 24px", color: "#9b9b9b", fontSize: 15 }}>
            Discover concerts, conferences, workshops, and community gatherings.
          </p>

          {/* Search & Filter Controls */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1.6fr repeat(4, minmax(120px, 1fr))",
              gap: 10,
              background: "#222222",
              padding: 12,
              borderRadius: 16,
              border: "1px solid rgba(255,255,255,0.1)",
            }}
            className="ev-explore-bar"
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "0 10px" }}>
              <Search size={16} color="#9b9b9b" />
              <input
                type="text"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                  updateUrl({ q: e.target.value, page: 1 });
                }}
                placeholder="Search by event name, venue, or topic..."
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
              aria-label="Category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
                updateUrl({ category: e.target.value, page: 1 });
              }}
              style={{
                background: "#171717",
                color: "#ffffff",
                border: "1px solid rgba(255,255,255,0.12)",
                borderRadius: 10,
                padding: "10px 12px",
                fontSize: 13,
              }}
            >
              <option value="ALL">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Location"
              value={location}
              onChange={(e) => {
                setLocation(e.target.value);
                setPage(1);
                updateUrl({ location: e.target.value, page: 1 });
              }}
              style={{
                background: "#171717",
                color: "#ffffff",
                border: "1px solid rgba(255,255,255,0.12)",
                borderRadius: 10,
                padding: "10px 12px",
                fontSize: 13,
              }}
            >
              <option value="ALL">All Locations</option>
              {cities.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>

            <select
              aria-label="Date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setPage(1);
                updateUrl({ date: e.target.value, page: 1 });
              }}
              style={{
                background: "#171717",
                color: "#ffffff",
                border: "1px solid rgba(255,255,255,0.12)",
                borderRadius: 10,
                padding: "10px 12px",
                fontSize: 13,
              }}
            >
              <option value="">Any Date</option>
              <option value="today">Today</option>
              <option value="week">This Week</option>
              <option value="month">This Month</option>
            </select>

            <select
              aria-label="Price"
              value={price}
              onChange={(e) => {
                setPrice(e.target.value);
                setPage(1);
                updateUrl({ price: e.target.value, page: 1 });
              }}
              style={{
                background: "#171717",
                color: "#ffffff",
                border: "1px solid rgba(255,255,255,0.12)",
                borderRadius: 10,
                padding: "10px 12px",
                fontSize: 13,
              }}
            >
              <option value="">Free &amp; Paid</option>
              <option value="free">Free Only</option>
              <option value="paid">Paid Only</option>
            </select>
          </div>
        </div>
      </section>

      <main className="ev-container" style={{ padding: "32px 0 48px" }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            marginBottom: 24,
          }}
        >
          <div style={{ fontSize: 14, color: "#66615c", fontWeight: 600 }}>
            {loading ? "Searching events…" : `${total} event${total === 1 ? "" : "s"} found`}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <SlidersHorizontal size={15} color="#66615c" />
            <select
              aria-label="Sort events"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
                updateUrl({ sort: e.target.value, page: 1 });
              }}
              style={{
                background: "#ffffff",
                color: "#171717",
                border: "1px solid rgba(23,23,23,0.14)",
                borderRadius: 10,
                padding: "8px 12px",
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              <option value="upcoming">Sort: Upcoming</option>
              <option value="popular">Sort: Popular</option>
              <option value="latest">Sort: Latest</option>
            </select>
          </div>
        </div>

        {error && (
          <div
            style={{
              background: "#fff1ee",
              color: "#b93a25",
              padding: 16,
              borderRadius: 14,
              marginBottom: 20,
              fontWeight: 600,
            }}
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="ev-grid-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <EventCardSkeleton key={i} />
            ))}
          </div>
        ) : events.length > 0 ? (
          <>
            <div className="ev-grid-3">
              {events.map((event) => (
                <EventCard
                  key={event._id}
                  event={event}
                  isFavorite={favorites.includes(event._id)}
                  onToggleFavorite={toggleFavorite}
                />
              ))}
            </div>

            {totalPages > 1 && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  gap: 12,
                  marginTop: 36,
                }}
              >
                <button
                  type="button"
                  className="ev-btn ev-btn-outline-light"
                  disabled={page <= 1}
                  onClick={() => {
                    const next = Math.max(1, page - 1);
                    setPage(next);
                    updateUrl({ page: next });
                  }}
                >
                  Previous
                </button>
                <span style={{ fontSize: 14, fontWeight: 700 }}>
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  className="ev-btn ev-btn-outline-light"
                  disabled={page >= totalPages}
                  onClick={() => {
                    const next = Math.min(totalPages, page + 1);
                    setPage(next);
                    updateUrl({ page: next });
                  }}
                >
                  Next
                </button>
              </div>
            )}
          </>
        ) : (
          <div
            style={{
              background: "#ffffff",
              borderRadius: 22,
              padding: 52,
              textAlign: "center",
              border: "1px solid rgba(23,23,23,0.08)",
            }}
          >
            <Ticket size={32} color="#ff684a" />
            <h2 style={{ margin: "14px 0 8px", fontSize: 22, fontWeight: 800 }}>
              No matching events
            </h2>
            <p style={{ margin: "0 0 20px", color: "#66615c" }}>
              Try clearing your filters or searching a different keyword.
            </p>
            <button type="button" className="ev-btn ev-btn-coral" onClick={resetFilters}>
              Reset all filters
            </button>
          </div>
        )}
      </main>

      <ClientFooter />
    </div>
  );
}

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <div className="ev-page">
          <ClientNavbar />
          <div className="ev-container" style={{ padding: "48px 0" }}>
            <div className="ev-grid-3">
              {[0, 1, 2].map((i) => (
                <EventCardSkeleton key={i} />
              ))}
            </div>
          </div>
        </div>
      }
    >
      <ExploreContent />
    </Suspense>
  );
}
