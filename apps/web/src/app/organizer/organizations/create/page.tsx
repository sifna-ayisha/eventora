"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, ImagePlus, Upload } from "lucide-react";
import { API_BASE, apiFetch } from "@/lib/api";
import { clearFormDraft, readFormDraft, writeFormDraft } from "@/lib/form-drafts";
import { PortalShell } from "@/components/portal-shell";

type OrganizationDraft = { name: string; description: string; email: string; phone: string; website: string; address: string; city: string; timeZone: string; instagram: string; linkedin: string };
const empty: OrganizationDraft = { name: "", description: "", email: "", phone: "", website: "", address: "", city: "", timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", instagram: "", linkedin: "" };
const steps = ["Basics", "Branding", "Contact", "Review"];

export default function CreateOrganizationPage() {
  const router = useRouter();
  const draftKey = "eventora:organization-create-form";
  const [step, setStep] = useState(0);
  const [data, setData] = useState(empty);
  const [draftRestored, setDraftRestored] = useState(false);
  const [logo, setLogo] = useState<File | null>(null);
  const [banner, setBanner] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const draft = readFormDraft<{ data?: Partial<OrganizationDraft>; step?: number }>(draftKey);
      if (draft?.data) setData((current) => ({ ...current, ...draft.data }));
      if (typeof draft?.step === "number" && draft.step >= 0 && draft.step < steps.length) setStep(draft.step);
      setDraftRestored(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [draftKey]);
  useEffect(() => {
    if (draftRestored) writeFormDraft(draftKey, { data, step });
  }, [data, draftKey, draftRestored, step]);
  const set = (key: keyof OrganizationDraft, value: string) => setData((current) => ({ ...current, [key]: value }));
  function selectImage(file: File, target: "logo" | "banner") {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setError("Choose a JPG, PNG, or WebP image."); return; }
    if (file.size > 10 * 1024 * 1024) { setError("Images must be 10 MB or smaller."); return; }
    setError(""); (target === "logo" ? setLogo : setBanner)(file);
  }
  async function upload(file: File, module: string) {
    const body = new FormData(); body.append("file", file);
    const response = await fetch(`${API_BASE}/uploads/${module}`, { method: "POST", credentials: "include", body });
    const result = await response.json().catch(() => null) as { file?: { relativePath: string }; error?: string } | null;
    if (!response.ok || !result?.file) throw new Error(result?.error || "Could not upload organization image");
    return result.file.relativePath;
  }
  async function create() {
    if (!data.name.trim()) { setError("Add an organization name before creating the workspace."); setStep(0); return; }
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) { setError("Enter a valid contact email."); setStep(2); return; }
    setSaving(true); setError(""); setProgress("Creating workspace and assigning you as owner…");
    try {
      const { organization } = await apiFetch<{ organization: { _id: string } }>("/organizations", { method: "POST", body: JSON.stringify({ name: data.name, description: data.description, email: data.email, phone: data.phone, website: data.website, address: data.address, city: data.city, timeZone: data.timeZone, socialLinks: { instagram: data.instagram, linkedin: data.linkedin } }) });
      setProgress("Saving workspace brand images…");
      const [logoUrl, bannerUrl] = await Promise.all([logo ? upload(logo, "organization-logos") : Promise.resolve(""), banner ? upload(banner, "organization-banners") : Promise.resolve("")]);
      if (logoUrl || bannerUrl) await apiFetch(`/organizations/${organization._id}`, { method: "PATCH", body: JSON.stringify({ logoUrl, bannerUrl }) });
      clearFormDraft(draftKey);
      window.localStorage.setItem("eventora-notice", `Your ${data.name} workspace is ready. You’re its owner.`);
      router.push("/organizer/dashboard"); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create organization"); }
    finally { setSaving(false); setProgress(""); }
  }
  return <PortalShell portal="organizer" title="Create organization" eyebrow="NEW WORKSPACE">
    <div className="phase3-org-create-intro"><p>Create a separate workspace for another organization. You’ll be assigned as its owner, and it will become your active workspace.</p></div>
    <div className="phase3-wizard phase3-org-wizard"><nav className="phase3-wizard-nav" aria-label="Organization setup steps">{steps.map((label, index) => <button key={label} className={step === index ? "active" : ""} onClick={() => setStep(index)}><span>{index < step ? <Check size={13} /> : index + 1}</span>{label}</button>)}</nav><section className="phase3-step-panel">
      {step === 0 && <><h2>Give your workspace a name</h2><p>This will be the organization identity shown to your team and attendees.</p><div className="phase3-form-fields"><Field label="Organization name" wide><input value={data.name} maxLength={120} onChange={(e) => set("name", e.target.value)} placeholder="Your organization" /></Field><Field label="Description" wide><textarea value={data.description} maxLength={2000} onChange={(e) => set("description", e.target.value)} placeholder="What does your organization do?" /></Field><Field label="Timezone" wide><input value={data.timeZone} onChange={(e) => set("timeZone", e.target.value)} /></Field></div></>}
      {step === 1 && <><h2>Brand the workspace</h2><p>Add a logo and banner now, or upload them later from organization settings.</p><div className="phase3-form-grid"><UploadCard label="Organization logo" file={logo} select={(file) => selectImage(file, "logo")} clear={() => setLogo(null)} /><UploadCard label="Organization banner" file={banner} select={(file) => selectImage(file, "banner")} clear={() => setBanner(null)} /></div></>}
      {step === 2 && <><h2>Add contact information</h2><p>These details help attendees get in touch with your organization.</p><div className="phase3-form-fields"><Field label="Contact email"><input type="email" value={data.email} onChange={(e) => set("email", e.target.value)} /></Field><Field label="Phone"><input value={data.phone} onChange={(e) => set("phone", e.target.value)} /></Field><Field label="Website" wide><input type="url" value={data.website} onChange={(e) => set("website", e.target.value)} placeholder="https://" /></Field><Field label="Street address"><input value={data.address} onChange={(e) => set("address", e.target.value)} /></Field><Field label="City"><input value={data.city} onChange={(e) => set("city", e.target.value)} /></Field><Field label="Instagram"><input value={data.instagram} onChange={(e) => set("instagram", e.target.value)} /></Field><Field label="LinkedIn"><input value={data.linkedin} onChange={(e) => set("linkedin", e.target.value)} /></Field></div></>}
      {step === 3 && <><h2>Review your workspace</h2><p>Confirm these details before you create the organization.</p><div className="phase3-org-review"><span className="phase3-org-card-avatar">{data.name.slice(0, 1) || "O"}</span><div><h3>{data.name || "Your organization"}</h3><p>{data.description || "No description added"}</p></div></div><div className="phase3-review-details"><span><b>Contact</b>{data.email || "Not provided"}</span><span><b>Location</b>{[data.city, data.address].filter(Boolean).join(", ") || "Not provided"}</span><span><b>Brand assets</b>{[logo && "Logo", banner && "Banner"].filter(Boolean).join(" and ") || "Can be added later"}</span><span><b>Timezone</b>{data.timeZone}</span></div></>}
      {error && <div className="phase3-form-error" role="alert">{error}</div>}{progress && <div className="phase3-progress" role="status">{progress}</div>}
      <div className="phase3-step-footer"><button className="phase3-button phase3-button-secondary" disabled={!step || saving} onClick={() => setStep((current) => current - 1)}><ArrowLeft size={14} /> Back</button>{step < 3 ? <button className="phase3-button phase3-button-primary" onClick={() => setStep((current) => current + 1)}>Continue <ArrowRight size={14} /></button> : <button className="phase3-button phase3-button-primary" disabled={saving} onClick={() => void create()}>{saving ? "Creating…" : "Create organization"}</button>}</div>
    </section></div>
  </PortalShell>;
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) { return <label className={`phase3-field ${wide ? "phase3-field-wide" : ""}`}>{label}{children}</label>; }
function UploadCard({ label, file, select, clear }: { label: string; file: File | null; select: (file: File) => void; clear: () => void }) { const [preview, setPreview] = useState(""); function choose(file?: File) { if (!file) return; select(file); setPreview(URL.createObjectURL(file)); } return <div className="phase3-form-section"><h2>{label}</h2><p>JPG, PNG, or WebP up to 10 MB.</p><div className="phase3-upload-preview">{preview ? <img src={preview} alt="Selected image preview" /> : <span><ImagePlus size={22} /> {file?.name || "No image selected"}</span>}</div><label className="phase3-button phase3-button-secondary phase3-file-button"><Upload size={14} /> Choose image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { choose(e.target.files?.[0]); e.currentTarget.value = ""; }} /></label>{file && <button className="phase3-text-action" onClick={() => { clear(); setPreview(""); }}>Remove</button>}</div>; }
