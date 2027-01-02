"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, Trash2, Users } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ErrorPanel, LoadingPanel, StatusPill } from "@/components/portal-shell";

const CATEGORIES = [
  ["VIP", "VIP"],
  ["GENERAL", "General"],
  ["FAMILY", "Family"],
  ["CORPORATE", "Corporate"],
  ["SPONSOR", "Sponsor"],
  ["SPEAKER", "Speaker"],
  ["STAFF", "Staff"],
  ["COMPLIMENTARY", "Complimentary"],
] as const;

type GuestRow = {
  _id: string;
  invoiceNumber: string;
  name: string;
  phone: string;
  email: string;
  category: string;
  accompanyingPersons: number;
  ticketType: string;
  totalDuePaise: number;
  amountPaidPaise: number;
  balanceDuePaise: number;
  paymentStatus: string;
};

type Summary = {
  totalGuests: number;
  totalChargesPaise: number;
  totalCollectedPaise: number;
  totalBalanceDuePaise: number;
};

const inr = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const toPaise = (rupees: string) => Math.max(0, Math.round((Number(rupees) || 0) * 100));

const emptyForm = {
  name: "",
  phone: "",
  email: "",
  category: "GENERAL",
  accompanyingPersons: "0",
  ticketType: "",
  registrationFee: "0",
  foodCharges: "0",
  accommodationCharges: "0",
  transportCharges: "0",
  specialServiceCharges: "0",
  customCharges: "0",
  discount: "0",
};

export function GuestManagement({ eventId }: { eventId: string }) {
  const [guests, setGuests] = useState<GuestRow[]>([]);
  const [summary, setSummary] = useState<Summary>({
    totalGuests: 0,
    totalChargesPaise: 0,
    totalCollectedPaise: 0,
    totalBalanceDuePaise: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ guests: GuestRow[]; summary: Summary }>(
        `/events/${eventId}/guests`,
      );
      setGuests(data.guests);
      setSummary(data.summary);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load guests");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function addGuest(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const created = await apiFetch<{ guest: GuestRow }>(`/events/${eventId}/guests`, {
        method: "POST",
        body: JSON.stringify({
          name: form.name,
          phone: form.phone,
          email: form.email,
          category: form.category,
          accompanyingPersons: Number(form.accompanyingPersons) || 0,
          ticketType: form.ticketType,
          registrationFeePaise: toPaise(form.registrationFee),
          foodChargesPaise: toPaise(form.foodCharges),
          accommodationChargesPaise: toPaise(form.accommodationCharges),
          transportChargesPaise: toPaise(form.transportCharges),
          specialServiceChargesPaise: toPaise(form.specialServiceCharges),
          customChargesPaise: toPaise(form.customCharges),
          discountPaise: toPaise(form.discount),
        }),
      });
      setGuests((prev) => [created.guest, ...prev]);
      setForm(emptyForm);
      setNotice("Guest added with invoice generated");
      void load();
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Could not add guest");
    } finally {
      setBusy(false);
    }
  }

  async function recordPayment(guest: GuestRow) {
    const raw = window.prompt(
      `Record payment for ${guest.name} (Balance due: ${inr(guest.balanceDuePaise)}). Enter amount in ₹:`,
      (guest.balanceDuePaise / 100).toFixed(2),
    );
    if (!raw) return;
    const amountPaise = toPaise(raw);
    if (amountPaise <= 0) return;
    setBusy(true);
    try {
      await apiFetch(`/events/${eventId}/guests/${guest._id}/payments`, {
        method: "POST",
        body: JSON.stringify({ amountPaise, method: "UPI" }),
      });
      setNotice(`Payment of ${inr(amountPaise)} recorded for ${guest.name}`);
      await load();
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Could not record payment");
    } finally {
      setBusy(false);
    }
  }

  async function removeGuest(guestId: string) {
    setBusy(true);
    try {
      await apiFetch(`/events/${eventId}/guests/${guestId}`, { method: "DELETE" });
      await load();
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Could not remove guest");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingPanel label="Loading guests and charges" />;
  if (error) return <ErrorPanel message={error} retry={() => { setLoading(true); void load(); }} />;

  return (
    <div style={{ display: "grid", gap: 20 }}>
      {notice && <div className="phase3-notice" role="status">{notice}</div>}

      <div className="phase3-detail-stats">
        <article className="phase3-detail-stat"><span>Total guests (incl. +1s)</span><b>{summary.totalGuests.toLocaleString()}</b></article>
        <article className="phase3-detail-stat"><span>Total guest charges</span><b>{inr(summary.totalChargesPaise)}</b></article>
        <article className="phase3-detail-stat"><span>Amount collected</span><b>{inr(summary.totalCollectedPaise)}</b></article>
        <article className="phase3-detail-stat"><span>Balance due</span><b>{inr(summary.totalBalanceDuePaise)}</b></article>
      </div>

      <section className="phase3-panel" style={{ padding: 24 }}>
        <div className="phase3-panel-header" style={{ marginBottom: 20 }}>
          <div>
            <h2 style={{ display: "flex", alignItems: "center", gap: 8, margin: 0 }}><Users size={18} /> Guests &amp; guest charges</h2>
            <p style={{ margin: "4px 0 0" }}>Add guests, customize optional charges with consent, and record partial or full payments.</p>
          </div>
        </div>
        <form
          onSubmit={(e) => void addGuest(e)}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 16,
            marginBottom: 24,
            padding: 20,
            borderRadius: 12,
            border: "1px solid rgba(0,0,0,0.08)",
            background: "rgba(0,0,0,0.015)",
          }}
        >
          <label className="phase3-field">Guest name<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Arjun Nair" /></label>
          <label className="phase3-field">Phone<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
          <label className="phase3-field">Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label className="phase3-field">Category<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATEGORIES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
          <label className="phase3-field">Accompanying persons<input type="number" min="0" value={form.accompanyingPersons} onChange={(e) => setForm({ ...form, accompanyingPersons: e.target.value })} /></label>
          <label className="phase3-field">Ticket type<input value={form.ticketType} onChange={(e) => setForm({ ...form, ticketType: e.target.value })} placeholder="VIP / Pass" /></label>
          <label className="phase3-field">Registration fee (₹)<input type="number" min="0" step="0.01" value={form.registrationFee} onChange={(e) => setForm({ ...form, registrationFee: e.target.value })} /></label>
          <label className="phase3-field">Food charges (₹)<input type="number" min="0" step="0.01" value={form.foodCharges} onChange={(e) => setForm({ ...form, foodCharges: e.target.value })} /></label>
          <label className="phase3-field">Accommodation (₹)<input type="number" min="0" step="0.01" value={form.accommodationCharges} onChange={(e) => setForm({ ...form, accommodationCharges: e.target.value })} /></label>
          <label className="phase3-field">Transport (₹)<input type="number" min="0" step="0.01" value={form.transportCharges} onChange={(e) => setForm({ ...form, transportCharges: e.target.value })} /></label>
          <label className="phase3-field">Custom charges (₹)<input type="number" min="0" step="0.01" value={form.customCharges} onChange={(e) => setForm({ ...form, customCharges: e.target.value })} /></label>
          <label className="phase3-field">Discount (₹)<input type="number" min="0" step="0.01" value={form.discount} onChange={(e) => setForm({ ...form, discount: e.target.value })} /></label>
          <div style={{ display: "flex", alignItems: "end" }}>
            <button className="phase3-button phase3-button-primary" disabled={busy}><Plus size={14} /> Add guest</button>
          </div>
        </form>

        {guests.length ? (
          <div className="phase3-table-wrap phase3-table-embedded">
            <table className="phase3-table">
              <thead><tr><th>Invoice</th><th>Guest</th><th>Category</th><th>Total Due</th><th>Paid</th><th>Balance</th><th>Status</th><th /></tr></thead>
              <tbody>
                {guests.map((g) => (
                  <tr key={g._id}>
                    <td><small>{g.invoiceNumber}</small></td>
                    <td className="phase3-table-name">{g.name}<br /><small>{g.phone || g.email || ""}</small></td>
                    <td>{g.category}</td>
                    <td>{inr(g.totalDuePaise)}</td>
                    <td>{inr(g.amountPaidPaise)}</td>
                    <td>{inr(g.balanceDuePaise)}</td>
                    <td><StatusPill status={g.paymentStatus} /></td>
                    <td style={{ display: "flex", gap: 6 }}>
                      {g.balanceDuePaise > 0 && (
                        <button className="phase3-button phase3-button-secondary" disabled={busy} onClick={() => void recordPayment(g)}>Pay</button>
                      )}
                      <button className="phase3-icon-action" aria-label="Remove guest" disabled={busy} onClick={() => void removeGuest(g._id)}><Trash2 size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="phase3-inline-empty">No guests added yet.</p>}
      </section>
    </div>
  );
}
