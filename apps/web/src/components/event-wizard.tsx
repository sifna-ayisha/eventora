"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ImagePlus, Plus, Trash2, Upload } from "lucide-react";
import { API_BASE, apiFetch, privateMediaUrl } from "@/lib/api";
import { clearFormDraft, readFormDraft, writeFormDraft } from "@/lib/form-drafts";

type TicketType = { name: string; price: number; capacity?: number; salesStartAt?: string; salesEndAt?: string };
type Field = { key: string; label: string; type: "TEXT" | "EMAIL" | "PHONE" | "SELECT" | "CHECKBOX"; required: boolean; options: string[] };
type EventFormData = {
  name: string; slug: string; shortDescription: string; description: string; category: string; eventType: "PHYSICAL" | "VIRTUAL" | "HYBRID"; visibility: "PUBLIC" | "PRIVATE";
  bannerUrl: string; thumbnailUrl: string; startsAt: string; endsAt: string; timeZone: string; venue: string; address: string; city: string; locationUrl: string; meetingUrl: string;
  capacity?: number; maxTicketsPerUser: number; ticketCategories: TicketType[]; registrationOpensAt: string; registrationClosesAt: string; registrationsEnabled: boolean;
  approvalRequired: boolean; registrationFields: Field[]; terms: string; cancellationPolicy: string; status: "DRAFT" | "PUBLISHED";
};
const blank: EventFormData = {
  name: "", slug: "", shortDescription: "", description: "", category: "Conference", eventType: "PHYSICAL", visibility: "PUBLIC", bannerUrl: "", thumbnailUrl: "",
  startsAt: "", endsAt: "", timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", venue: "", address: "", city: "", locationUrl: "", meetingUrl: "",
  capacity: undefined, maxTicketsPerUser: 5, ticketCategories: [{ name: "General admission", price: 0 }], registrationOpensAt: "", registrationClosesAt: "", registrationsEnabled: true,
  approvalRequired: false, registrationFields: [], terms: "", cancellationPolicy: "", status: "DRAFT",
};
const steps = ["Basics", "Branding", "Date & venue", "Tickets", "Registration", "Review"];
const toLocalInput = (value?: string | Date) => value ? new Date(value).toISOString().slice(0, 16) : "";

export function EventWizard({ eventId, initial }: { eventId?: string; initial?: Partial<EventFormData> & Record<string, unknown> }) {
  const router = useRouter();
  const draftKey = `eventora:event-form:${eventId || "new"}`;
  const [step, setStep] = useState(0);
  const [draftRestored, setDraftRestored] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<EventFormData>(() => ({
    ...blank,
    ...initial,
    startsAt: toLocalInput(initial?.startsAt as string | undefined),
    endsAt: toLocalInput(initial?.endsAt as string | undefined),
    registrationOpensAt: toLocalInput(initial?.registrationOpensAt as string | undefined),
    registrationClosesAt: toLocalInput(initial?.registrationClosesAt as string | undefined),
    ticketCategories: (initial?.ticketCategories as TicketType[] | undefined)?.map((ticket) => ({ ...ticket })) || blank.ticketCategories,
    registrationFields: (initial?.registrationFields as Field[] | undefined)?.map((field) => ({ ...field })) || [],
  }));
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const draft = readFormDraft<{ data?: Partial<EventFormData>; step?: number }>(draftKey);
      if (draft?.data) setData((current) => ({ ...current, ...draft.data }));
      if (typeof draft?.step === "number" && draft.step >= 0 && draft.step < steps.length) setStep(draft.step);
      setDraftRestored(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [draftKey]);
  useEffect(() => {
    if (draftRestored) writeFormDraft(draftKey, { data, step });
  }, [data, draftKey, draftRestored, step]);
  const set = <K extends keyof EventFormData>(key: K, value: EventFormData[K]) => setData((current) => ({ ...current, [key]: value }));
  const patchTicket = (index: number, values: Partial<TicketType>) => set("ticketCategories", data.ticketCategories.map((ticket, i) => i === index ? { ...ticket, ...values } : ticket));

  async function uploadImage(file: File, field: "bannerUrl" | "thumbnailUrl") {
    setError("");
    if (!file.type.startsWith("image/") || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setError("Choose a JPG, PNG, or WebP image."); return; }
    if (file.size > 10 * 1024 * 1024) { setError("Images must be 10 MB or smaller."); return; }
    const body = new FormData(); body.append("file", file);
    try {
      const response = await fetch(`${API_BASE}/uploads/${field === "bannerUrl" ? "event-banners" : "event-thumbnails"}`, { method: "POST", credentials: "include", body });
      const result = await response.json().catch(() => null) as { file?: { relativePath: string }; error?: string } | null;
      if (!response.ok || !result?.file) throw new Error(result?.error || "Image upload failed");
      set(field, result.file.relativePath);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Image upload failed"); }
  }

  async function save(publish: boolean) {
    setError("");
    if (!data.name.trim() || !data.startsAt || !data.endsAt) { setError("Add an event title, start date, and end date before continuing."); setStep(!data.name.trim() ? 0 : 2); return; }
    setSaving(true);
    try {
      const payload = {
        name: data.name.trim(),
        slug: data.slug.trim() || undefined,
        description: data.description.trim(),
        shortDescription: data.shortDescription.trim(),
        category: data.category.trim() || "General",
        eventType: data.eventType,
        visibility: data.visibility,
        bannerUrl: data.bannerUrl || "",
        thumbnailUrl: data.thumbnailUrl || "",
        startsAt: data.startsAt,
        endsAt: data.endsAt,
        timeZone: data.timeZone || "UTC",
        venue: data.venue.trim(),
        address: data.address.trim(),
        city: data.city.trim(),
        meetingUrl: data.meetingUrl.trim(),
        capacity: data.capacity ? Number(data.capacity) : undefined,
        maxTicketsPerUser: Number(data.maxTicketsPerUser) || 5,
        approvalRequired: Boolean(data.approvalRequired),
        terms: data.terms.trim(),
        cancellationPolicy: data.cancellationPolicy.trim(),
        registrationOpensAt: data.registrationOpensAt || undefined,
        registrationClosesAt: data.registrationClosesAt || undefined,
        registrationsEnabled: Boolean(data.registrationsEnabled),
        ticketCategories: data.ticketCategories
          .filter((ticket) => ticket.name.trim().length > 0)
          .map((ticket) => ({
            name: ticket.name.trim(),
            price: Number(ticket.price) || 0,
            capacity: ticket.capacity ? Number(ticket.capacity) : undefined,
            salesStartAt: ticket.salesStartAt || undefined,
            salesEndAt: ticket.salesEndAt || undefined,
          })),
        registrationFields: data.registrationFields
          .filter((field) => field.label.trim().length > 0)
          .map((field) => ({
            key: field.key,
            label: field.label.trim(),
            type: field.type,
            required: Boolean(field.required),
            options: Array.isArray(field.options) ? field.options.filter(Boolean) : [],
          })),
        status: publish ? "DRAFT" : data.status,
      };
      const result = eventId
        ? await apiFetch<{ event: { _id: string } }>(`/events/${eventId}`, { method: "PATCH", body: JSON.stringify(payload) })
        : await apiFetch<{ event: { _id: string } }>("/events", { method: "POST", body: JSON.stringify(payload) });
      if (publish) await apiFetch(`/events/${result.event._id}/publish`, { method: "POST" });
      setDraftRestored(false);
      clearFormDraft(draftKey);
      if (!eventId) {
        setData(blank);
        setStep(0);
      }
      router.push(`/organizer/events/${result.event._id}`);
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save this event"); }
    finally { setSaving(false); }
  }

  return <div className="phase3-wizard">
    <nav className="phase3-wizard-nav" aria-label="Event setup steps">{steps.map((label, index) => <button className={step === index ? "active" : ""} key={label} onClick={() => setStep(index)}><span>{index < step ? <Check size={13} /> : index + 1}</span>{label}</button>)}</nav>
    <div className="phase3-wizard-content">
      <section className="phase3-step-panel">
        {step === 0 && <><h2>Start with the essentials</h2><p>Set the details people will use to recognize and find this event.</p><div className="phase3-form-fields">
          <Field label="Event title" wide><input value={data.name} maxLength={120} onChange={(e) => { const name = e.target.value; setData((current) => ({ ...current, name, slug: current.slug || slugify(name) })); }} placeholder="e.g. Creative Futures Summit" /></Field>
          <Field label="Event URL slug"><input value={data.slug} onChange={(e) => set("slug", slugify(e.target.value))} placeholder="creative-futures-summit" /></Field>
          <Field label="Category"><input value={data.category} onChange={(e) => set("category", e.target.value)} placeholder="Conference" /></Field>
          <Field label="Event format"><select value={data.eventType} onChange={(e) => set("eventType", e.target.value as EventFormData["eventType"])}><option value="PHYSICAL">In person</option><option value="VIRTUAL">Virtual</option><option value="HYBRID">Hybrid</option></select></Field>
          <Field label="Visibility"><select value={data.visibility} onChange={(e) => set("visibility", e.target.value as EventFormData["visibility"])}><option value="PUBLIC">Public event page</option><option value="PRIVATE">Private event</option></select></Field>
          <Field label="Short description" wide><textarea maxLength={280} value={data.shortDescription} onChange={(e) => set("shortDescription", e.target.value)} placeholder="One sentence that makes people want to know more." /></Field>
          <Field label="Full description" wide><textarea value={data.description} onChange={(e) => set("description", e.target.value)} placeholder="What will attendees experience? Add the details that matter." /></Field>
        </div></>}
        {step === 1 && <><h2>Make it look like your event</h2><p>Choose images that give attendees a feel for what’s ahead.</p><div className="phase3-form-grid">{(["bannerUrl", "thumbnailUrl"] as const).map((key) => <div className="phase3-form-section" key={key}><h2>{key === "bannerUrl" ? "Event banner" : "Event thumbnail"}</h2><p>{key === "bannerUrl" ? "A wide image for the public event page." : "A compact image used in event listings."}</p><label className="phase3-image-preview">{data[key] ? <img crossOrigin="use-credentials" src={privateMediaUrl(data[key])} alt="Event image preview" /> : <span><ImagePlus size={22} /> Select an image</span>}</label><label className="phase3-button phase3-button-secondary phase3-file-button"><Upload size={14} /> {data[key] ? "Replace image" : "Upload image"}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadImage(file, key); e.currentTarget.value = ""; }} /></label>{data[key] && <button type="button" className="phase3-text-action" onClick={() => set(key, "")}><Trash2 size={13} /> Remove image</button>}</div>)}</div></>}
        {step === 2 && <><h2>When and where</h2><p>Tell attendees how to join, whether they’re in the room or online.</p><div className="phase3-form-fields"><Field label="Start date and time"><input type="datetime-local" value={data.startsAt} onChange={(e) => set("startsAt", e.target.value)} /></Field><Field label="End date and time"><input type="datetime-local" value={data.endsAt} onChange={(e) => set("endsAt", e.target.value)} /></Field><Field label="Timezone"><input value={data.timeZone} onChange={(e) => set("timeZone", e.target.value)} placeholder="Asia/Kolkata" /></Field><Field label="Venue name"><input value={data.venue} onChange={(e) => set("venue", e.target.value)} placeholder="Venue or online event" /></Field><Field label="Street address" wide><input value={data.address} onChange={(e) => set("address", e.target.value)} placeholder="Street address" /></Field><Field label="City"><input value={data.city} onChange={(e) => set("city", e.target.value)} /></Field><Field label="Map or venue link"><input type="url" value={data.locationUrl} onChange={(e) => set("locationUrl", e.target.value)} placeholder="https://" /></Field>{data.eventType !== "PHYSICAL" && <Field label="Online meeting URL" wide><input type="url" value={data.meetingUrl} onChange={(e) => set("meetingUrl", e.target.value)} placeholder="https://" /></Field>}</div></>}
        {step === 3 && <><h2>Tickets and capacity</h2><p>Set availability, price, and the number of passes each guest can claim.</p><div className="phase3-form-fields"><Field label="Total event capacity"><input type="number" min="1" value={data.capacity ?? ""} onChange={(e) => set("capacity", e.target.value ? Number(e.target.value) : undefined)} placeholder="Unlimited" /></Field><Field label="Per person limit"><input type="number" min="1" max="100" value={data.maxTicketsPerUser} onChange={(e) => set("maxTicketsPerUser", Number(e.target.value))} /></Field></div><div className="phase3-section-head"><div><h2>Ticket types</h2><p>Use a zero price for free admission.</p></div><button className="phase3-button phase3-button-secondary" onClick={() => set("ticketCategories", [...data.ticketCategories, { name: "", price: 0 }])}><Plus size={14} /> Add ticket</button></div><div className="phase3-ticket-types">{data.ticketCategories.map((ticket, index) => <div className="phase3-ticket-type" key={index}><Field label="Ticket name"><input value={ticket.name} onChange={(e) => patchTicket(index, { name: e.target.value })} placeholder="General admission" /></Field><Field label="Price"><input type="number" min="0" step="0.01" value={ticket.price} onChange={(e) => patchTicket(index, { price: Number(e.target.value) })} /></Field><Field label="Quantity"><input type="number" min="1" value={ticket.capacity ?? ""} onChange={(e) => patchTicket(index, { capacity: e.target.value ? Number(e.target.value) : undefined })} placeholder="Unlimited" /></Field><button className="phase3-icon-action" aria-label="Remove ticket" disabled={data.ticketCategories.length < 2} onClick={() => set("ticketCategories", data.ticketCategories.filter((_, i) => i !== index))}><Trash2 size={16} /></button></div>)}</div></>}
        {step === 4 && <><h2>Registration preferences</h2><p>Control timing, questions, and how you handle attendee requests.</p><div className="phase3-form-fields"><Field label="Registration opens"><input type="datetime-local" value={data.registrationOpensAt} onChange={(e) => set("registrationOpensAt", e.target.value)} /></Field><Field label="Registration closes"><input type="datetime-local" value={data.registrationClosesAt} onChange={(e) => set("registrationClosesAt", e.target.value)} /></Field><Field label="Accept registrations"><select value={String(data.registrationsEnabled)} onChange={(e) => set("registrationsEnabled", e.target.value === "true")}><option value="true">Open</option><option value="false">Closed</option></select></Field><Field label="Registration approval"><select value={String(data.approvalRequired)} onChange={(e) => set("approvalRequired", e.target.value === "true")}><option value="false">Confirm automatically</option><option value="true">Approve each registration</option></select></Field><Field label="Terms and conditions" wide><textarea value={data.terms} onChange={(e) => set("terms", e.target.value)} /></Field><Field label="Cancellation policy" wide><textarea value={data.cancellationPolicy} onChange={(e) => set("cancellationPolicy", e.target.value)} /></Field></div><div className="phase3-section-head"><div><h2>Attendee questions</h2><p>Ask for details beyond a name and email.</p></div><button className="phase3-button phase3-button-secondary" onClick={() => set("registrationFields", [...data.registrationFields, { key: `question${data.registrationFields.length + 1}`, label: "", type: "TEXT", required: false, options: [] }])}><Plus size={14} /> Add question</button></div>{data.registrationFields.map((field, index) => <div className="phase3-ticket-type" key={`${field.key}-${index}`}><Field label="Question"><input value={field.label} onChange={(e) => set("registrationFields", data.registrationFields.map((item, i) => i === index ? { ...item, label: e.target.value } : item))} placeholder="What would you like to ask?" /></Field><Field label="Answer type"><select value={field.type} onChange={(e) => set("registrationFields", data.registrationFields.map((item, i) => i === index ? { ...item, type: e.target.value as Field["type"] } : item))}><option value="TEXT">Short answer</option><option value="EMAIL">Email</option><option value="PHONE">Phone</option><option value="CHECKBOX">Checkbox</option></select></Field><label className="phase3-check-field"><input type="checkbox" checked={field.required} onChange={(e) => set("registrationFields", data.registrationFields.map((item, i) => i === index ? { ...item, required: e.target.checked } : item))} /> Required</label><button className="phase3-icon-action" onClick={() => set("registrationFields", data.registrationFields.filter((_, i) => i !== index))} aria-label="Remove question"><Trash2 size={16} /></button></div>)}</>}
        {step === 5 && <><h2>Review your event</h2><p>Check the essentials, then save your event as a draft or publish it.</p><div className="phase3-review-card"><div className="phase3-review-image">{data.bannerUrl && <img crossOrigin="use-credentials" src={privateMediaUrl(data.bannerUrl)} alt="" />}</div><div><span className="phase3-review-kicker">{data.category} · {data.eventType.toLowerCase()}</span><h3>{data.name || "Your event title"}</h3><p>{data.shortDescription || "Add a short description to introduce your event."}</p><div className="phase3-review-meta">{data.startsAt && new Date(data.startsAt).toLocaleString()} · {data.venue || data.city || "Venue to be confirmed"}</div></div></div><div className="phase3-review-details"><span><b>Visibility</b>{data.visibility}</span><span><b>Tickets</b>{data.ticketCategories.length} type(s)</span><span><b>Capacity</b>{data.capacity || "Unlimited"}</span><span><b>Attendee questions</b>{data.registrationFields.length}</span></div></>}
        {error && <div className="phase3-form-error" role="alert">{error}</div>}
        <div className="phase3-step-footer"><button className="phase3-button phase3-button-secondary" disabled={step === 0 || saving} onClick={() => setStep((current) => current - 1)}><ArrowLeft size={14} /> Back</button>{step < steps.length - 1 ? <button className="phase3-button phase3-button-primary" onClick={() => setStep((current) => current + 1)}>Continue <ArrowRight size={14} /></button> : <div className="phase3-form-actions"><Link href="/organizer/events" className="phase3-button phase3-button-secondary">Cancel</Link><button className="phase3-button phase3-button-secondary" disabled={saving} onClick={() => void save(false)}>{saving ? "Saving…" : "Save as draft"}</button><button className="phase3-button phase3-button-primary" disabled={saving} onClick={() => void save(true)}>{saving ? "Saving…" : eventId ? "Save & publish" : "Publish event"}</button></div>}</div>
      </section>
    </div>
  </div>;
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) { return <label className={`phase3-field ${wide ? "phase3-field-wide" : ""}`}>{label}{children}</label>; }
function slugify(value: string) { return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80); }

