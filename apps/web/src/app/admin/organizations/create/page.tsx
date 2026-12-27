"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, BadgeCheck, Building2, Save, ShieldCheck, Users } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { clearFormDraft, readFormDraft, writeFormDraft } from "@/lib/form-drafts";
import { PortalShell } from "@/components/portal-shell";

type OrganizationInput = {
  name: string;
  description: string;
  contactEmail: string;
  phone: string;
  city: string;
  plan: "FREE" | "STARTER" | "PROFESSIONAL" | "ENTERPRISE";
  ownerName: string;
  ownerEmail: string;
  ownerPassword: string;
};

const initial: OrganizationInput = {
  name: "", description: "", contactEmail: "", phone: "", city: "", plan: "FREE",
  ownerName: "", ownerEmail: "", ownerPassword: "",
};

export default function AdminCreateOrganizationPage() {
  const router = useRouter();
  const draftKey = "eventora:admin-organization-create-form";
  const [form, setForm] = useState(initial);
  const [draftRestored, setDraftRestored] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const draft = readFormDraft<Partial<OrganizationInput>>(draftKey);
      if (draft) setForm((current) => ({ ...current, ...draft, ownerPassword: "" }));
      setDraftRestored(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [draftKey]);
  useEffect(() => {
    if (draftRestored) {
      const safeForm = { ...form };
      safeForm.ownerPassword = "";
      writeFormDraft(draftKey, safeForm);
    }
  }, [draftKey, draftRestored, form]);
  const set = <K extends keyof OrganizationInput>(key: K, value: OrganizationInput[K]) => setForm((current) => ({ ...current, [key]: value }));
  const slugPreview = form.name.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "your-organization";
  const planName = form.plan.charAt(0) + form.plan.slice(1).toLowerCase();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await apiFetch<{ organization: { _id: string } }>("/platform/organizations", {
        method: "POST",
        body: JSON.stringify(form),
      });
      clearFormDraft(draftKey);
      router.push(`/admin/organizations/${result.organization._id}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create organization");
    } finally { setBusy(false); }
  }

  return <PortalShell portal="admin" title="Add organization" eyebrow="NEW WORKSPACE">
    <Link className="phase3-back-link" href="/admin/organizations"><ArrowLeft size={14} /> Organization directory</Link>
    <div className="phase3-admin-create-heading"><span><Building2 size={19} /></span><div><p>WORKSPACE SETUP</p><h2>Bring a new organization on board</h2><small>Set up its workspace and owner account in one step.</small></div></div>
    <div className="phase3-admin-create-layout">
      <form className="phase3-panel phase3-admin-create-form" onSubmit={(event) => void submit(event)}>
        <section className="phase3-admin-create-section">
          <div className="phase3-admin-create-section-head"><span>01</span><div><h3>Organization profile</h3><p>These details identify the workspace across Eventora.</p></div></div>
          <div className="phase3-admin-create-fields">
            <Field label="Organization name" wide><input required minLength={2} maxLength={120} value={form.name} onChange={(event) => set("name", event.target.value)} placeholder="Northstar Events" /></Field>
            <Field label="Plan"><select value={form.plan} onChange={(event) => set("plan", event.target.value as OrganizationInput["plan"])}><option value="FREE">Free</option><option value="STARTER">Starter</option><option value="PROFESSIONAL">Professional</option><option value="ENTERPRISE">Enterprise</option></select></Field>
            <Field label="City"><input value={form.city} onChange={(event) => set("city", event.target.value)} placeholder="City" /></Field>
            <Field label="Contact email"><input type="email" value={form.contactEmail} onChange={(event) => set("contactEmail", event.target.value)} placeholder="hello@organization.com" /></Field>
            <Field label="Organization phone"><input type="tel" value={form.phone} onChange={(event) => set("phone", event.target.value)} placeholder="Optional" /></Field>
            <Field label="Short description" wide><textarea maxLength={2000} value={form.description} onChange={(event) => set("description", event.target.value)} placeholder="What does this organization do?" /></Field>
          </div>
        </section>
        <section className="phase3-admin-create-section">
          <div className="phase3-admin-create-section-head"><span>02</span><div><h3>Workspace owner</h3><p>The owner can sign in and manage events and team members.</p></div></div>
          <div className="phase3-admin-create-fields">
            <Field label="Owner name"><input required minLength={2} maxLength={120} autoComplete="name" value={form.ownerName} onChange={(event) => set("ownerName", event.target.value)} placeholder="Full name" /></Field>
            <Field label="Owner email"><input required type="email" autoComplete="email" value={form.ownerEmail} onChange={(event) => set("ownerEmail", event.target.value)} placeholder="owner@organization.com" /></Field>
            <Field label="Initial password" wide><input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={form.ownerPassword} onChange={(event) => set("ownerPassword", event.target.value)} placeholder="At least 12 characters" /><small>Share it with the owner through a secure channel.</small></Field>
          </div>
        </section>
        {error && <div className="phase3-form-error" role="alert">{error}</div>}
        <footer className="phase3-admin-create-footer"><Link href="/admin/organizations" className="phase3-button phase3-button-secondary">Cancel</Link><button className="phase3-button phase3-button-primary" disabled={busy}><Save size={14} /> {busy ? "Creating workspace…" : "Create workspace"}</button></footer>
      </form>
      <aside className="phase3-admin-create-aside">
        <div className="phase3-admin-create-preview"><div className="phase3-admin-create-preview-top"><span>WORKSPACE PREVIEW</span><BadgeCheck size={16} /></div><div className="phase3-admin-create-preview-org"><i>{form.name.trim().slice(0, 1).toUpperCase() || "O"}</i><div><h3>{form.name.trim() || "Your organization"}</h3><small>eventora.com/o/{slugPreview}</small></div></div><div className="phase3-admin-create-plan"><span>Plan</span><b>{planName}</b></div></div>
        <div className="phase3-admin-create-note"><div><Users size={16} /><b>Owner access</b></div><p>{form.ownerEmail || "Owner email will appear here"}</p><span>The owner account is created with the workspace and added as its organization owner.</span></div>
        <div className="phase3-admin-create-note"><div><ShieldCheck size={16} /><b>Secure setup</b></div><span>The initial password is hashed before storage and is not returned by the API.</span></div>
      </aside>
    </div>
  </PortalShell>;
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return <label className={`phase3-field ${wide ? "phase3-admin-create-field-wide" : ""}`}>{label}{children}</label>;
}
