"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { ErrorPanel, LoadingPanel, PortalShell } from "@/components/portal-shell";

type OverviewResponse = {
  organizations: Array<{ _id: string; name: string; status: string }>;
  events: Array<{ _id: string; name: string; organizationId: string; status: string }>;
  operations: {
    programsCount: number;
    speakersCount: number;
    mealSchedulesCount: number;
  };
  guestTotals: {
    count: number;
    headcount: number;
    duePaise: number;
    collectedPaise: number;
    balancePaise: number;
  };
  speakerTotals: {
    committedPaise: number;
    paidPaise: number;
    outstandingPaise: number;
  };
  cateringTotals: {
    orders: number;
    estimatedPaise: number;
    actualPaise: number;
    paidPaise: number;
    outstandingPaise: number;
  };
  platformFinance: {
    platformCommissionPaise: number;
    grossTicketVolumePaise: number;
  };
  organizerFinance: {
    revenueCollectedPaise: number;
    revenueOutstandingPaise: number;
    expensesCommittedPaise: number;
    expensesPaidPaise: number;
    expensesOutstandingPaise: number;
    actualProfitPaise: number;
  };
};

const inr = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function AdminOperationsPage() {
  const [organizationId, setOrganizationId] = useState("");
  const [eventId, setEventId] = useState("");
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (organizationId) params.set("organizationId", organizationId);
    if (eventId) params.set("eventId", eventId);
    try {
      const res = await apiFetch<OverviewResponse>(
        `/platform/operations/overview${params.toString() ? `?${params.toString()}` : ""}`,
      );
      setData(res);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load global operations");
    } finally {
      setLoading(false);
    }
  }, [organizationId, eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <PortalShell portal="admin" title="Global Event Operations" eyebrow="SUPER ADMIN">
      <section className="phase3-panel" style={{ padding: 24, marginBottom: 20 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
          <label className="phase3-field">
            Organizer
            <select
              value={organizationId}
              onChange={(e) => {
                setOrganizationId(e.target.value);
                setEventId("");
              }}
            >
              <option value="">All Organizers</option>
              {data?.organizations.map((org) => (
                <option key={org._id} value={org._id}>{org.name}</option>
              ))}
            </select>
          </label>
          <label className="phase3-field">
            Event
            <select value={eventId} onChange={(e) => setEventId(e.target.value)}>
              <option value="">All Events</option>
              {data?.events.map((ev) => (
                <option key={ev._id} value={ev._id}>{ev.name}</option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {loading && <LoadingPanel label="Loading global operations" />}
      {!loading && error && <ErrorPanel message={error} retry={() => void load()} />}
      {!loading && !error && data && (
        <div style={{ display: "grid", gap: 20 }}>
          <div className="phase3-detail-stats">
            <article className="phase3-detail-stat"><span>Programs &amp; schedules</span><b>{data.operations.programsCount}</b></article>
            <article className="phase3-detail-stat"><span>Speakers &amp; performers</span><b>{data.operations.speakersCount}</b></article>
            <article className="phase3-detail-stat"><span>Guests (incl. +1s)</span><b>{data.guestTotals.headcount}</b></article>
            <article className="phase3-detail-stat"><span>Meal schedules</span><b>{data.operations.mealSchedulesCount}</b></article>
          </div>

          <section className="phase3-panel" style={{ padding: 24 }}>
            <h2 style={{ marginTop: 0 }}>Eventora Platform Revenue (Separate from Organizer Revenue)</h2>
            <div className="phase3-detail-stats">
              <article className="phase3-detail-stat"><span>Gross ticket volume</span><b>{inr(data.platformFinance.grossTicketVolumePaise)}</b></article>
              <article className="phase3-detail-stat"><span>Platform commission</span><b>{inr(data.platformFinance.platformCommissionPaise)}</b></article>
            </div>
          </section>

          <section className="phase3-panel" style={{ padding: 24 }}>
            <h2 style={{ marginTop: 0 }}>Organizer Event Finance</h2>
            <div className="phase3-detail-stats">
              <article className="phase3-detail-stat"><span>Revenue collected</span><b>{inr(data.organizerFinance.revenueCollectedPaise)}</b></article>
              <article className="phase3-detail-stat"><span>Outstanding receivables</span><b>{inr(data.organizerFinance.revenueOutstandingPaise)}</b></article>
              <article className="phase3-detail-stat"><span>Expenses committed</span><b>{inr(data.organizerFinance.expensesCommittedPaise)}</b></article>
              <article className="phase3-detail-stat"><span>Expenses paid</span><b>{inr(data.organizerFinance.expensesPaidPaise)}</b></article>
              <article className="phase3-detail-stat"><span>Speaker payments paid</span><b>{inr(data.speakerTotals.paidPaise)}</b></article>
              <article className="phase3-detail-stat"><span>Catering paid</span><b>{inr(data.cateringTotals.paidPaise)}</b></article>
              <article className="phase3-detail-stat"><span>Actual profit</span><b>{inr(data.organizerFinance.actualProfitPaise)}</b></article>
            </div>
          </section>
        </div>
      )}
    </PortalShell>
  );
}
