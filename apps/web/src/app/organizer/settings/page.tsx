"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { API_BASE, apiFetch, privateMediaUrl } from "@/lib/api";
import { useRouter } from "next/navigation";
import { ErrorPanel, LoadingPanel, PortalShell, StatusPill } from "@/components/portal-shell";
import { ArrowUpRight, Building2, Save } from "lucide-react";

type Organization = { _id: string; name: string; slug: string; description: string; logoUrl: string; bannerUrl: string; email: string; phone: string; website: string; address: string; city: string; timeZone: string; plan: string; status: string; socialLinks: { instagram: string; linkedin: string; x: string } };
type Session = { activeOrganizationId?: string };

export default function OrganizationSettingsPage() {
  const router = useRouter();
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [draft, setDraft] = useState<Partial<Organization>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const refresh = useCallback(async () => {
    try {
      const session = await apiFetch<Session>("/auth/portal/session");
      if (!session.activeOrganizationId) throw new Error("Select an organization first.");
      const { organization: current } = await apiFetch<{ organization: Organization }>(`/organizations/${session.activeOrganizationId}`);
      setOrganization(current); setDraft(current);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load organization settings"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void refresh(), 0); return () => window.clearTimeout(timer); }, [refresh]);
  const set = (key: keyof Organization, value: string) => setDraft((current) => ({ ...current, [key]: value }));
  async function upload(file: File, key: "logoUrl" | "bannerUrl") {
    setError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setError("Choose a JPG, PNG, or WebP image."); return; }
    if (file.size > 10 * 1024 * 1024) { setError("Images must be 10 MB or smaller."); return; }
    const body = new FormData(); body.append("file", file);
    const moduleName = key === "logoUrl" ? "organization-logos" : "organization-banners";
    try {
      const response = await fetch(`${API_BASE}/uploads/${moduleName}`, { method: "POST", credentials: "include", body });
      const result = await response.json().catch(() => null) as { file?: { relativePath: string }; error?: string } | null;
      if (!response.ok || !result?.file) throw new Error(result?.error || "Upload failed");
      set(key, result.file.relativePath);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Upload failed"); }
  }
  async function save() {
    if (!organization) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const { organization: updated } = await apiFetch<{ organization: Organization }>(`/organizations/${organization._id}`, { method: "PATCH", body: JSON.stringify({ name: draft.name, description: draft.description, logoUrl: draft.logoUrl, bannerUrl: draft.bannerUrl, email: draft.email, phone: draft.phone, website: draft.website, address: draft.address, city: draft.city, timeZone: draft.timeZone, socialLinks: draft.socialLinks }) });
      setOrganization(updated); setDraft(updated); setNotice("Organization profile updated.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save changes"); }
    finally { setSaving(false); }
  }
  async function archive() {
    if (!organization || !window.confirm(`Archive ${organization.name}? Its member access will be disabled.`)) return;
    try { await apiFetch(`/organizations/${organization._id}`, { method: "DELETE" }); const session = await apiFetch<Session>("/auth/portal/session"); router.push(session.activeOrganizationId ? "/organizer/dashboard" : "/organizer/organizations/create"); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not archive organization"); }
  }
  return <PortalShell portal="organizer" title="Organization settings" eyebrow="WORKSPACE PROFILE">
    {loading ? <LoadingPanel label="Loading organization profile" /> : error && !organization ? <ErrorPanel message={error} retry={() => { setLoading(true); setError(""); void refresh(); }} /> : organization ? <>
      <div className="phase3-settings-top"><div><p>Manage the identity, contact details, and public profile for your active workspace.</p></div><Link href="/organizer/organizations/create" className="phase3-button phase3-button-secondary"><Building2 size={14} /> Add organization <ArrowUpRight size={14} /></Link></div>
      <section className="phase3-panel phase3-organization-settings">
        <header><div><span className="phase3-org-settings-icon"><Building2 size={18} /></span><div><h2>{organization.name}</h2><p>eventora.com/o/{organization.slug} · {organization.plan} plan</p></div></div><StatusPill status={organization.status} /></header>
        {draft.bannerUrl && <div className="phase3-settings-banner"><img crossOrigin="use-credentials" src={privateMediaUrl(draft.bannerUrl)} alt="Organization banner" /></div>}
        <div className="phase3-form-grid"><section className="phase3-form-section"><h2>Organization information</h2><p>Help attendees and partners learn about your organization.</p><div className="phase3-form-fields"><Field label="Organization name"><input value={draft.name || ""} onChange={(e) => set("name", e.target.value)} /></Field><Field label="Timezone"><input value={draft.timeZone || "UTC"} onChange={(e) => set("timeZone", e.target.value)} /></Field><Field label="Description" wide><textarea value={draft.description || ""} maxLength={2000} onChange={(e) => set("description", e.target.value)} /></Field><Field label="Website"><input value={draft.website || ""} onChange={(e) => set("website", e.target.value)} placeholder="https://" /></Field><Field label="City"><input value={draft.city || ""} onChange={(e) => set("city", e.target.value)} /></Field><Field label="Address" wide><input value={draft.address || ""} onChange={(e) => set("address", e.target.value)} /></Field></div></section>
          <section className="phase3-form-section"><h2>Brand assets</h2><p>Use clear, high-quality images for your public organization profile.</p><div className="phase3-brand-asset-grid"><AssetUpload title="Organization logo" value={draft.logoUrl || ""} onChange={(file) => void upload(file, "logoUrl")} onRemove={() => set("logoUrl", "")} /><AssetUpload title="Organization banner" value={draft.bannerUrl || ""} onChange={(file) => void upload(file, "bannerUrl")} onRemove={() => set("bannerUrl", "")} /></div><h2 className="phase3-contact-heading">Contact details</h2><div className="phase3-form-fields"><Field label="Contact email"><input type="email" value={draft.email || ""} onChange={(e) => set("email", e.target.value)} /></Field><Field label="Phone"><input value={draft.phone || ""} onChange={(e) => set("phone", e.target.value)} /></Field><Field label="Instagram"><input value={draft.socialLinks?.instagram || ""} onChange={(e) => setDraft((current) => ({ ...current, socialLinks: { instagram: e.target.value, linkedin: current.socialLinks?.linkedin || "", x: current.socialLinks?.x || "" } }))} /></Field><Field label="LinkedIn"><input value={draft.socialLinks?.linkedin || ""} onChange={(e) => setDraft((current) => ({ ...current, socialLinks: { instagram: current.socialLinks?.instagram || "", linkedin: e.target.value, x: current.socialLinks?.x || "" } }))} /></Field></div></section></div>
        {error && <div className="phase3-form-error">{error}</div>}{notice && <div className="phase3-notice" role="status">{notice}</div>}
        <footer className="phase3-settings-footer"><div><b>Organization lifecycle</b><small>Archiving disables this organization and its active memberships.</small><button className="phase3-button phase3-button-danger" onClick={() => void archive()}>Archive organization</button></div><button className="phase3-button phase3-button-primary" disabled={saving} onClick={() => void save()}><Save size={14} /> {saving ? "Saving…" : "Save changes"}</button></footer>
      </section>
    </> : null}
  </PortalShell>;
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) { return <label className={`phase3-field ${wide ? "phase3-field-wide" : ""}`}>{label}{children}</label>; }
function AssetUpload({ title, value, onChange, onRemove }: { title: string; value: string; onChange: (file: File) => void; onRemove: () => void }) { return <div className="phase3-asset-upload"><b>{title}</b><div className="phase3-asset-preview">{value ? <img crossOrigin="use-credentials" src={privateMediaUrl(value)} alt={`${title} preview`} /> : <span><Building2 size={20} /> No image uploaded</span>}</div><div><label className="phase3-button phase3-button-secondary">Upload<input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { const file = e.target.files?.[0]; if (file) onChange(file); e.currentTarget.value = ""; }} /></label>{value && <button className="phase3-text-action" onClick={onRemove}>Remove</button>}</div></div>; }
