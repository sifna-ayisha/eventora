"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CalendarDays, Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ErrorPanel, LoadingPanel, StatusPill } from "@/components/portal-shell";
import { SpeakerManagement } from "@/components/speaker-management";

const PROGRAM_CATEGORIES = [
  ["WELCOME_REGISTRATION", "Welcome & Registration"],
  ["INAUGURATION", "Inauguration"],
  ["CEREMONY", "Ceremony"],
  ["SPEECH_PRESENTATION", "Speech & Presentation"],
  ["SPEAKER_SESSION", "Speaker Session"],
  ["PERFORMANCE", "Performance & Entertainment"],
  ["COMPETITION", "Competition"],
  ["WORKSHOP", "Workshop & Activity"],
  ["FOOD_REFRESHMENTS", "Food & Refreshments"],
  ["BREAK", "Break"],
  ["NETWORKING", "Networking"],
  ["AWARDS", "Awards & Recognition"],
  ["CLOSING_CEREMONY", "Closing Ceremony"],
  ["OTHER", "Other / Custom"],
] as const;

type ProgramItem = {
  _id: string;
  title: string;
  category: string;
  topic?: string;
  description?: string;
  startsAt: string;
  endsAt: string;
  venue?: string;
  stage?: string;
  responsibleStaff?: string;
  capacity?: number;
  status: string;
  internalNotes?: string;
  isPublic: boolean;
  allowOverlap?: boolean;
};

const emptyForm = {
  title: "",
  category: "CEREMONY",
  customCategory: "",
  topic: "",
  startsAt: "",
  endsAt: "",
  venue: "",
  stage: "",
  responsibleStaff: "",
  capacity: "",
  status: "PLANNED",
  internalNotes: "",
  isPublic: true,
  allowOverlap: false,
};

export function ProgramManagement({ eventId }: { eventId: string }) {
  const [section, setSection] = useState<"timeline" | "speakers">("timeline");
  const [programs, setPrograms] = useState<ProgramItem[]>([]);
  const [filterCategory, setFilterCategory] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ programs: ProgramItem[] }>(
        `/events/${eventId}/programs`,
      );
      setPrograms(data.programs);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load schedule");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function addProgram(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    const resolvedCategory =
      form.category === "OTHER"
        ? form.customCategory.trim() || "OTHER"
        : form.category;
    try {
      const created = await apiFetch<{ program: ProgramItem }>(`/events/${eventId}/programs`, {
        method: "POST",
        body: JSON.stringify({
          title: form.title,
          category: resolvedCategory,
          topic: form.topic,
          startsAt: form.startsAt,
          endsAt: form.endsAt,
          venue: form.venue,
          stage: form.stage,
          responsibleStaff: form.responsibleStaff,
          capacity: form.capacity ? Number(form.capacity) : undefined,
          status: form.status,
          internalNotes: form.internalNotes,
          isPublic: form.isPublic,
          allowOverlap: form.allowOverlap,
        }),
      });
      setPrograms((prev) =>
        [...prev, created.program].sort(
          (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
        ),
      );
      setForm(emptyForm);
      setNotice("Program added to schedule");
      void load();
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Could not add program");
    } finally {
      setBusy(false);
    }
  }

  async function togglePublic(item: ProgramItem) {
    setBusy(true);
    try {
      await apiFetch(`/events/${eventId}/programs/${item._id}`, {
        method: "PATCH",
        body: JSON.stringify({ isPublic: !item.isPublic }),
      });
      await load();
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Could not update visibility");
    } finally {
      setBusy(false);
    }
  }

  async function sendReminder(item: ProgramItem) {
    setBusy(true);
    setNotice("");
    try {
      const res = await apiFetch<{ queued: number; totalRecipients: number }>(
        `/events/${eventId}/programs/${item._id}/remind`,
        { method: "POST" },
      );
      setNotice(
        `Reminder queued for ${res.queued} new customer(s) (${res.totalRecipients} total confirmed).`,
      );
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Could not queue reminders");
    } finally {
      setBusy(false);
    }
  }

  async function removeProgram(programId: string) {
    setBusy(true);
    try {
      await apiFetch(`/events/${eventId}/programs/${programId}`, {
        method: "DELETE",
      });
      await load();
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Could not remove program");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingPanel label="Loading event schedule" />;
  if (error) return <ErrorPanel message={error} retry={() => { setLoading(true); void load(); }} />;

  const visible = filterCategory
    ? programs.filter((p) => p.category === filterCategory)
    : programs;

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button
          type="button"
          className={`phase3-button ${section === "timeline" ? "phase3-button-primary" : "phase3-button-secondary"}`}
          onClick={() => setSection("timeline")}
        >
          Program Timeline
        </button>
        <button
          type="button"
          className={`phase3-button ${section === "speakers" ? "phase3-button-primary" : "phase3-button-secondary"}`}
          onClick={() => setSection("speakers")}
        >
          Speakers & Performers (Optional)
        </button>
      </div>
      {section === "speakers" ? (
        <SpeakerManagement eventId={eventId} />
      ) : (
      <>
      {notice && <div className="phase3-notice" role="status">{notice}</div>}

      <section className="phase3-panel" style={{ padding: 24 }}>
        <div className="phase3-panel-header" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 20 }}>
          <div>
            <h2 style={{ display: "flex", alignItems: "center", gap: 8, margin: 0 }}>
              <CalendarDays size={18} /> Program &amp; schedule
            </h2>
            <p style={{ margin: "4px 0 0" }}>Universal timeline for any event type. Automatic conflict detection prevents overlapping programs on the same stage.</p>
          </div>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            aria-label="Filter by category"
            style={{ minWidth: 180, maxWidth: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid var(--border, #e2e8f0)", background: "#fff", fontSize: 14 }}
          >
            <option value="">All categories</option>
            {PROGRAM_CATEGORIES.map(([v, label]) => (
              <option key={v} value={v}>{label}</option>
            ))}
          </select>
        </div>

        <form
          onSubmit={(e) => void addProgram(e)}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 16,
            marginBottom: 24,
            padding: 20,
            borderRadius: 12,
            border: "1px solid rgba(0,0,0,0.08)",
            background: "rgba(0,0,0,0.015)",
          }}
        >
          <label className="phase3-field">Program title<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Opening Ceremony" /></label>
          <label className="phase3-field">Category<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{PROGRAM_CATEGORIES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
          {form.category === "OTHER" && (
            <label className="phase3-field">Custom category name<input required maxLength={80} value={form.customCategory} onChange={(e) => setForm({ ...form, customCategory: e.target.value })} placeholder="e.g. Ring Exchange" /></label>
          )}
          <label className="phase3-field">Start date &amp; time<input required type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} /></label>
          <label className="phase3-field">End date &amp; time<input required type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} /></label>
          <label className="phase3-field">Venue / hall<input value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} placeholder="Main Hall" /></label>
          <label className="phase3-field">Stage / area<input value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })} placeholder="Stage A" /></label>
          <label className="phase3-field">Responsible staff<input value={form.responsibleStaff} onChange={(e) => setForm({ ...form, responsibleStaff: e.target.value })} placeholder="Optional" /></label>
          <label className="phase3-field">Status<select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="PLANNED">Planned</option><option value="ONGOING">Ongoing</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option></select></label>
          <label className="phase3-field" style={{ gridColumn: "1 / -1" }}>Internal notes<input value={form.internalNotes} onChange={(e) => setForm({ ...form, internalNotes: e.target.value })} placeholder="Private organizer note" /></label>
          <div style={{ gridColumn: "1 / -1", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, paddingTop: 4 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 20 }}>
              <label className="phase3-check-field" style={{ display: "inline-flex", alignItems: "center", gap: 8, margin: 0, cursor: "pointer" }}><input type="checkbox" checked={form.isPublic} onChange={(e) => setForm({ ...form, isPublic: e.target.checked })} /> Public</label>
              <label className="phase3-check-field" style={{ display: "inline-flex", alignItems: "center", gap: 8, margin: 0, cursor: "pointer" }}><input type="checkbox" checked={form.allowOverlap} onChange={(e) => setForm({ ...form, allowOverlap: e.target.checked })} /> Allow overlap</label>
            </div>
            <button className="phase3-button phase3-button-primary" disabled={busy}><Plus size={14} /> Add program</button>
          </div>
        </form>

        {visible.length ? (
          <div className="phase3-table-wrap phase3-table-embedded">
            <table className="phase3-table">
              <thead><tr><th>Time</th><th>Program</th><th>Category</th><th>Venue / Stage</th><th>Status</th><th>Visibility</th><th /></tr></thead>
              <tbody>
                {visible.map((item) => (
                  <tr key={item._id}>
                    <td>
                      <small>{new Date(item.startsAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })}</small>
                      <br />
                      <small>to {new Date(item.endsAt).toLocaleTimeString(undefined, { timeStyle: "short" })}</small>
                    </td>
                    <td className="phase3-table-name">
                      {item.title}
                      {item.internalNotes && <><br /><small>Note: {item.internalNotes}</small></>}
                    </td>
                    <td><StatusPill status={PROGRAM_CATEGORIES.find(([v]) => v === item.category)?.[1] || item.category.replace(/_/g, " ")} /></td>
                    <td>{[item.venue, item.stage].filter(Boolean).join(" · ") || "—"}</td>
                    <td><StatusPill status={item.status} /></td>
                    <td>
                      <button
                        className="phase3-button phase3-button-secondary"
                        disabled={busy}
                        onClick={() => void togglePublic(item)}
                      >
                        {item.isPublic ? <><Eye size={13} /> Public</> : <><EyeOff size={13} /> Private</>}
                      </button>
                    </td>
                    <td style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="phase3-button phase3-button-secondary"
                        disabled={busy}
                        onClick={() => void sendReminder(item)}
                      >
                        Remind
                      </button>
                      <button className="phase3-icon-action" aria-label="Remove program" disabled={busy} onClick={() => void removeProgram(item._id)}>
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="phase3-inline-empty">No programs scheduled yet.</p>}
      </section>
      </>
      )}
    </div>
  );
}
