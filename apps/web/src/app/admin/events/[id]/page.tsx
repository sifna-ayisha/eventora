"use client";

import Link from "next/link";
import { Suspense, use, useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ErrorPanel, LoadingPanel, PortalShell, StatusPill } from "@/components/portal-shell";

type Details = {
  event: {
    _id: string;
    name: string;
    slug: string;
    category: string;
    status: string;
    startsAt: string;
    endsAt: string;
    venue?: string;
    city?: string;
    description?: string;
    registrationCount?: number;
  };
  organization: { _id: string; name: string; status: string } | null;
  programs: Array<{ _id: string; title: string; category?: string; startsAt: string; endsAt: string; stage?: string; status?: string }>;
  speakers: Array<{ _id: string; name: string; role?: string; designation?: string; biography?: string }>;
  guests: Array<{ _id: string; invoiceNumber: string; name: string; category: string; ticketType?: string; totalDuePaise: number; amountPaidPaise: number; balanceDuePaise: number; paymentStatus: string }>;
  guestTotals: { count: number; duePaise: number; paidPaise: number; balancePaise: number };
  cateringOrders: Array<{ _id: string; catererName: string; totalPlates: number; totalCostPaise: number; advancePaidPaise: number; remainingPaise: number; paymentStatus: string }>;
  teamMembers: Array<{ _id: string; name: string; email: string; role: string; responsibilities?: string }>;
  tasks: Array<{ _id: string; title: string; priority: string; status: string }>;
  expenses: Array<{ _id: string; category: string; description: string; amountMinor: number; status: string }>;
  expensesTotalMinor: number;
  resources: Array<{ _id: string; name: string; category: string; quantity: number; notes?: string }>;
};

const TABS = [
  ["overview", "Overview"],
  ["programs", "Program & Schedule"],
  ["speakers", "Speakers & Performers"],
  ["guests", "Guests & Charges"],
  ["catering", "Catering"],
  ["staff", "Staff & Volunteers"],
  ["tasks", "Tasks"],
  ["finance", "Finance & Expenses"],
  ["resources", "Resources"],
] as const;

const inr = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function AdminEventDetailContent({ id }: { id: string }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("overview");
  const [data, setData] = useState<Details | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await apiFetch<Details>(`/platform/events/${id}/details`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load event details");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingPanel label="Loading event details" />;
  if (error || !data) return <ErrorPanel message={error || "Event not found"} retry={() => void load()} />;

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <Link className="phase3-back-link" href="/admin/events"><ArrowLeft size={14} /> Back to All Events</Link>

      <section className="phase3-panel" style={{ padding: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <div>
            <StatusPill status={data.event.status} />
            <h2 style={{ margin: "8px 0 4px" }}>{data.event.name}</h2>
            <p style={{ margin: 0, color: "#64748b" }}>
              Organizer: <strong>{data.organization?.name || "—"}</strong> · {data.event.category} · {[data.event.venue, data.event.city].filter(Boolean).join(", ")}
            </p>
          </div>
          <div style={{ textAlign: "right", color: "#64748b", fontSize: 14 }}>
            <div>{new Date(data.event.startsAt).toLocaleDateString()}</div>
            <div>{data.event.registrationCount || 0} registrations</div>
          </div>
        </div>
      </section>

      <nav
        className="phase3-detail-tabs"
        style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: 8, alignItems: "center" }}
      >
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`phase3-button ${tab === key ? "phase3-button-primary" : "phase3-button-secondary"}`}
            onClick={() => setTab(key)}
            style={{ padding: "8px 14px", fontSize: 13.5 }}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === "overview" && (
        <div style={{ display: "grid", gap: 20 }}>
          <div className="phase3-detail-stats">
            <article className="phase3-detail-stat"><span>Guests</span><b>{data.guestTotals.count}</b></article>
            <article className="phase3-detail-stat"><span>Guest Collected</span><b>{inr(data.guestTotals.paidPaise)}</b></article>
            <article className="phase3-detail-stat"><span>Guest Balance</span><b>{inr(data.guestTotals.balancePaise)}</b></article>
            <article className="phase3-detail-stat"><span>Speakers</span><b>{data.speakers.length}</b></article>
            <article className="phase3-detail-stat"><span>Staff</span><b>{data.teamMembers.length}</b></article>
            <article className="phase3-detail-stat"><span>Expenses</span><b>{inr(data.expensesTotalMinor)}</b></article>
            <article className="phase3-detail-stat"><span>Resources</span><b>{data.resources.length}</b></article>
          </div>
          {data.event.description && (
            <section className="phase3-panel" style={{ padding: 24 }}>
              <h3 style={{ marginTop: 0 }}>About This Event</h3>
              <p style={{ margin: 0, color: "#475569", lineHeight: 1.65 }}>{data.event.description}</p>
            </section>
          )}
          {data.guests.length > 0 && (
            <section className="phase3-panel" style={{ padding: 24, overflowX: "auto" }}>
              <h3 style={{ marginTop: 0 }}>Guests &amp; Charges ({data.guests.length})</h3>
              <table className="phase3-table">
                <thead><tr><th>Name</th><th>Category</th><th>Due</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead>
                <tbody>
                  {data.guests.map((g) => (
                    <tr key={g._id}>
                      <td className="phase3-table-name">{g.name}</td>
                      <td>{g.category}</td>
                      <td>{inr(g.totalDuePaise)}</td>
                      <td>{inr(g.amountPaidPaise)}</td>
                      <td>{inr(g.balanceDuePaise)}</td>
                      <td><StatusPill status={g.paymentStatus} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          {data.speakers.length > 0 && (
            <section className="phase3-panel" style={{ padding: 24 }}>
              <h3 style={{ marginTop: 0 }}>Speakers &amp; Performers ({data.speakers.length})</h3>
              <div style={{ display: "grid", gap: 12 }}>
                {data.speakers.map((s) => (
                  <div key={s._id} style={{ padding: 14, border: "1px solid #e5dbd0", borderRadius: 12 }}>
                    <strong>{s.name}</strong> · <small>{s.designation || s.role}</small>
                    {s.biography && <p style={{ margin: "6px 0 0", color: "#475569" }}>{s.biography}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}
          {data.teamMembers.length > 0 && (
            <section className="phase3-panel" style={{ padding: 24, overflowX: "auto" }}>
              <h3 style={{ marginTop: 0 }}>Staff &amp; Team ({data.teamMembers.length})</h3>
              <table className="phase3-table">
                <thead><tr><th>Name</th><th>Role</th><th>Email</th></tr></thead>
                <tbody>
                  {data.teamMembers.map((m) => (
                    <tr key={m._id}>
                      <td className="phase3-table-name">{m.name}</td>
                      <td>{m.role}</td>
                      <td>{m.email}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          {data.expenses.length > 0 && (
            <section className="phase3-panel" style={{ padding: 24, overflowX: "auto" }}>
              <h3 style={{ marginTop: 0 }}>Expenses ({inr(data.expensesTotalMinor)})</h3>
              <table className="phase3-table">
                <thead><tr><th>Category</th><th>Description</th><th>Amount</th><th>Status</th></tr></thead>
                <tbody>
                  {data.expenses.map((ex) => (
                    <tr key={ex._id}>
                      <td>{ex.category}</td>
                      <td className="phase3-table-name">{ex.description}</td>
                      <td>{inr(ex.amountMinor)}</td>
                      <td><StatusPill status={ex.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>
      )}

      {tab === "programs" && (
        <section className="phase3-panel" style={{ padding: 24 }}>
          {data.programs.length ? (
            <table className="phase3-table">
              <thead><tr><th>Title</th><th>Category</th><th>Time</th><th>Stage</th><th>Status</th></tr></thead>
              <tbody>
                {data.programs.map((p) => (
                  <tr key={p._id}>
                    <td className="phase3-table-name">{p.title}</td>
                    <td>{p.category || "—"}</td>
                    <td>{new Date(p.startsAt).toLocaleString()}</td>
                    <td>{p.stage || "—"}</td>
                    <td><StatusPill status={p.status || "PLANNED"} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="phase3-inline-empty">No programs scheduled for this event.</p>}
        </section>
      )}

      {tab === "speakers" && (
        <section className="phase3-panel" style={{ padding: 24 }}>
          {data.speakers.length ? (
            <div style={{ display: "grid", gap: 14 }}>
              {data.speakers.map((s) => (
                <article key={s._id} style={{ padding: 16, border: "1px solid #e5dbd0", borderRadius: 12 }}>
                  <strong>{s.name}</strong> · <small>{s.designation || s.role}</small>
                  {s.biography && <p style={{ margin: "6px 0 0", color: "#475569" }}>{s.biography}</p>}
                </article>
              ))}
            </div>
          ) : <p className="phase3-inline-empty">No speakers added yet.</p>}
        </section>
      )}

      {tab === "guests" && (
        <section className="phase3-panel" style={{ padding: 24, display: "grid", gap: 18 }}>
          <div className="phase3-detail-stats">
            <article className="phase3-detail-stat"><span>Total Due</span><b>{inr(data.guestTotals.duePaise)}</b></article>
            <article className="phase3-detail-stat"><span>Total Paid</span><b>{inr(data.guestTotals.paidPaise)}</b></article>
            <article className="phase3-detail-stat"><span>Balance</span><b>{inr(data.guestTotals.balancePaise)}</b></article>
          </div>
          {data.guests.length ? (
            <table className="phase3-table">
              <thead><tr><th>Invoice</th><th>Name</th><th>Category</th><th>Ticket</th><th>Due</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead>
              <tbody>
                {data.guests.map((g) => (
                  <tr key={g._id}>
                    <td><small>{g.invoiceNumber}</small></td>
                    <td className="phase3-table-name">{g.name}</td>
                    <td>{g.category}</td>
                    <td>{g.ticketType || "—"}</td>
                    <td>{inr(g.totalDuePaise)}</td>
                    <td>{inr(g.amountPaidPaise)}</td>
                    <td>{inr(g.balanceDuePaise)}</td>
                    <td><StatusPill status={g.paymentStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="phase3-inline-empty">No guest records for this event.</p>}
        </section>
      )}

      {tab === "catering" && (
        <section className="phase3-panel" style={{ padding: 24 }}>
          {data.cateringOrders.length ? (
            <table className="phase3-table">
              <thead><tr><th>Caterer</th><th>Plates</th><th>Total</th><th>Advance</th><th>Remaining</th><th>Status</th></tr></thead>
              <tbody>
                {data.cateringOrders.map((c) => (
                  <tr key={c._id}>
                    <td className="phase3-table-name">{c.catererName}</td>
                    <td>{c.totalPlates}</td>
                    <td>{inr(c.totalCostPaise)}</td>
                    <td>{inr(c.advancePaidPaise)}</td>
                    <td>{inr(c.remainingPaise)}</td>
                    <td><StatusPill status={c.paymentStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="phase3-inline-empty">No catering orders for this event.</p>}
        </section>
      )}

      {tab === "staff" && (
        <section className="phase3-panel" style={{ padding: 24 }}>
          {data.teamMembers.length ? (
            <table className="phase3-table">
              <thead><tr><th>Name</th><th>Role</th><th>Email</th><th>Responsibilities</th></tr></thead>
              <tbody>
                {data.teamMembers.map((m) => (
                  <tr key={m._id}>
                    <td className="phase3-table-name">{m.name}</td>
                    <td>{m.role}</td>
                    <td>{m.email}</td>
                    <td>{m.responsibilities || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="phase3-inline-empty">No staff members assigned to this event.</p>}
        </section>
      )}

      {tab === "tasks" && (
        <section className="phase3-panel" style={{ padding: 24 }}>
          {data.tasks.length ? (
            <table className="phase3-table">
              <thead><tr><th>Task</th><th>Priority</th><th>Status</th></tr></thead>
              <tbody>
                {data.tasks.map((t) => (
                  <tr key={t._id}>
                    <td className="phase3-table-name">{t.title}</td>
                    <td>{t.priority}</td>
                    <td><StatusPill status={t.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="phase3-inline-empty">No tasks added for this event.</p>}
        </section>
      )}

      {tab === "finance" && (
        <section className="phase3-panel" style={{ padding: 24, display: "grid", gap: 18 }}>
          <div className="phase3-detail-stats">
            <article className="phase3-detail-stat"><span>Guest Revenue (Collected)</span><b>{inr(data.guestTotals.paidPaise)}</b></article>
            <article className="phase3-detail-stat"><span>Guest Receivables</span><b>{inr(data.guestTotals.balancePaise)}</b></article>
            <article className="phase3-detail-stat"><span>Recorded Expenses</span><b>{inr(data.expensesTotalMinor)}</b></article>
            <article className="phase3-detail-stat"><span>Net (Guest − Expenses)</span><b>{inr(data.guestTotals.paidPaise - data.expensesTotalMinor)}</b></article>
          </div>
          {data.expenses.length ? (
            <table className="phase3-table">
              <thead><tr><th>Category</th><th>Description</th><th>Amount</th><th>Status</th></tr></thead>
              <tbody>
                {data.expenses.map((ex) => (
                  <tr key={ex._id}>
                    <td>{ex.category}</td>
                    <td className="phase3-table-name">{ex.description}</td>
                    <td>{inr(ex.amountMinor)}</td>
                    <td><StatusPill status={ex.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="phase3-inline-empty">No expenses recorded for this event.</p>}
        </section>
      )}

      {tab === "resources" && (
        <section className="phase3-panel" style={{ padding: 24 }}>
          {data.resources.length ? (
            <table className="phase3-table">
              <thead><tr><th>Resource</th><th>Category</th><th>Qty</th><th>Notes</th></tr></thead>
              <tbody>
                {data.resources.map((r) => (
                  <tr key={r._id}>
                    <td className="phase3-table-name">{r.name}</td>
                    <td>{r.category}</td>
                    <td>{r.quantity}</td>
                    <td>{r.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="phase3-inline-empty">No resources added for this event.</p>}
        </section>
      )}
    </div>
  );
}

export default function AdminEventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <Suspense fallback={<div className="phase3-loading">Loading event details</div>}>
      <PortalShell portal="admin" title="Event Details" eyebrow="SUPER ADMIN">
        <AdminEventDetailContent id={id} />
      </PortalShell>
    </Suspense>
  );
}
