"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Globe, Mail, Pencil, Phone, Plus, Search, Trash2, Upload, UserCheck, X } from "lucide-react";
import { API_BASE, apiFetch, privateMediaUrl } from "@/lib/api";
import { EmptyPanel, ErrorPanel, LoadingPanel } from "@/components/portal-shell";

type SpeakerRole =
  | "SPEAKER"
  | "PERFORMER"
  | "ARTIST"
  | "TRAINER"
  | "PANELIST"
  | "HOST"
  | "MODERATOR"
  | "CHIEF_GUEST"
  | "DJ"
  | "SINGER"
  | "DANCER"
  | "JUDGE"
  | "OTHER";

type Speaker = {
  _id: string;
  name: string;
  role?: SpeakerRole;
  designation?: string;
  organization?: string;
  topics?: string[];
  biography?: string;
  email?: string;
  phone?: string;
  photoUrl?: string;
  socialLinks?: { linkedin?: string; twitter?: string; website?: string };
  isPublished?: boolean;
};

const emptyForm = {
  name: "",
  role: "SPEAKER" as SpeakerRole,
  designation: "",
  organization: "",
  topics: "",
  biography: "",
  email: "",
  phone: "",
  photoUrl: "",
  linkedin: "",
  website: "",
  isPublished: true,
};

export function SpeakerManagement({ eventId }: { eventId: string }) {
  const [speakers, setSpeakers] = useState<Speaker[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [form, setForm] = useState(emptyForm);

  async function uploadPhoto(file: File) {
    setError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Images must be 10 MB or smaller.");
      return;
    }
    setUploadingPhoto(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch(`${API_BASE}/uploads/speaker-photos`, {
        method: "POST",
        credentials: "include",
        body,
      });
      const result = (await response.json().catch(() => null)) as {
        file?: { relativePath: string };
        error?: string;
      } | null;
      if (!response.ok || !result?.file) {
        throw new Error(result?.error || "Photo upload failed");
      }
      setForm((current) => ({ ...current, photoUrl: result.file!.relativePath }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Photo upload failed");
    } finally {
      setUploadingPhoto(false);
    }
  }

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await apiFetch<{ speakers: Speaker[] }>(`/events/${eventId}/speakers`);
      setSpeakers(res.speakers || []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load speakers");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return speakers.filter((s) => {
      if (roleFilter !== "ALL" && (s.role || "SPEAKER") !== roleFilter) return false;
      if (!q) return true;
      return [s.name, s.designation, s.organization, s.biography]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(q));
    });
  }, [speakers, search, roleFilter]);

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(true);
    setNotice("");
  }

  function openEdit(s: Speaker) {
    setEditingId(s._id);
    setForm({
      name: s.name || "",
      role: (s.role as SpeakerRole) || "SPEAKER",
      designation: s.designation || "",
      organization: s.organization || "",
      topics: (s.topics || []).join(", "),
      biography: s.biography || "",
      email: s.email || "",
      phone: s.phone || "",
      photoUrl: s.photoUrl || "",
      linkedin: s.socialLinks?.linkedin || "",
      website: s.socialLinks?.website || "",
      isPublished: s.isPublished !== false,
    });
    setShowForm(true);
    setNotice("");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    setError("");
    setNotice("");
    const payload = {
      name: form.name.trim(),
      role: form.role,
      designation: form.designation.trim(),
      organization: form.organization.trim(),
      topics: form.topics
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      biography: form.biography.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      photoUrl: form.photoUrl.trim(),
      socialLinks: {
        linkedin: form.linkedin.trim(),
        website: form.website.trim(),
      },
      isPublished: form.isPublished,
    };
    try {
      if (editingId) {
        const res = await apiFetch<{ speaker: Speaker }>(`/events/${eventId}/speakers/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setSpeakers((prev) => prev.map((s) => (s._id === editingId ? res.speaker : s)));
        setNotice("Speaker updated");
      } else {
        const res = await apiFetch<{ speaker: Speaker }>(`/events/${eventId}/speakers`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSpeakers((prev) => [res.speaker, ...prev]);
        setNotice("Speaker added");
      }
      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save speaker");
    } finally {
      setSaving(false);
    }
  }

  async function remove(speakerId: string, name: string) {
    if (!window.confirm(`Remove ${name} from this event?`)) return;
    setError("");
    setNotice("");
    try {
      await apiFetch(`/events/${eventId}/speakers/${speakerId}`, { method: "DELETE" });
      setSpeakers((prev) => prev.filter((s) => s._id !== speakerId));
      setNotice("Speaker removed");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not remove speaker");
    }
  }

  if (loading) return <LoadingPanel label="Loading speakers and performers" />;

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", flex: 1 }}>
          <div className="phase3-search-box" style={{ minWidth: 220, flex: "1 1 220px", maxWidth: 340 }}>
            <Search size={15} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search speakers, companies..."
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="phase3-select"
            aria-label="Filter by role"
          >
            <option value="ALL">All roles</option>
            <option value="SPEAKER">Speakers</option>
            <option value="PERFORMER">Performers</option>
            <option value="ARTIST">Artists</option>
            <option value="TRAINER">Trainers</option>
            <option value="PANELIST">Panelists</option>
          </select>
        </div>
        <button type="button" className="phase3-button phase3-button-primary" onClick={openCreate}>
          <Plus size={15} /> Add speaker
        </button>
      </div>

      {notice && (
        <div className="phase3-notice" role="status">
          {notice}
        </div>
      )}
      {error && (
        <ErrorPanel
          message={error}
          retry={() => {
            setLoading(true);
            void load();
          }}
        />
      )}

      {showForm && (
        <form
          onSubmit={submit}
          style={{
            background: "#ffffff",
            border: "1px solid #e5dbd0",
            borderRadius: 16,
            padding: 20,
            display: "grid",
            gap: 14,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              {editingId ? "Edit speaker" : "Add speaker or performer"}
            </h3>
            <button
              type="button"
              className="phase3-button phase3-button-secondary"
              onClick={() => setShowForm(false)}
            >
              <X size={14} /> Close
            </button>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 12,
            }}
          >
            <label className="phase3-field">
              <span>Full name *</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Dr. Asha Menon"
              />
            </label>
            <label className="phase3-field">
              <span>Role</span>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as SpeakerRole })}
              >
                <option value="SPEAKER">Speaker</option>
                <option value="PERFORMER">Performer</option>
                <option value="ARTIST">Artist</option>
                <option value="TRAINER">Trainer</option>
                <option value="PANELIST">Panelist</option>
              </select>
            </label>
            <label className="phase3-field">
              <span>Designation</span>
              <input
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                placeholder="Principal Architect"
              />
            </label>
            <label className="phase3-field">
              <span>Company / Organization</span>
              <input
                value={form.organization}
                onChange={(e) => setForm({ ...form, organization: e.target.value })}
                placeholder="CloudScale Labs"
              />
            </label>
            <label className="phase3-field">
              <span>Email</span>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="asha@example.com"
              />
            </label>
            <label className="phase3-field">
              <span>Phone</span>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98765 43210"
              />
            </label>
            <div className="phase3-field" style={{ display: "grid", gap: 8 }}>
              <span>Profile Photo (optional)</span>
              <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                {form.photoUrl && (
                  <img
                    crossOrigin="use-credentials"
                    src={privateMediaUrl(form.photoUrl)}
                    alt="Speaker preview"
                    style={{ width: 52, height: 52, borderRadius: 999, objectFit: "cover", border: "1px solid rgba(0,0,0,0.12)" }}
                  />
                )}
                <label className="phase3-button phase3-button-secondary phase3-file-button" style={{ cursor: "pointer" }}>
                  <Upload size={14} /> {uploadingPhoto ? "Uploading…" : form.photoUrl ? "Replace photo" : "Upload photo"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingPhoto}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void uploadPhoto(file);
                      e.currentTarget.value = "";
                    }}
                  />
                </label>
                {form.photoUrl && (
                  <button
                    type="button"
                    className="phase3-text-action"
                    onClick={() => setForm((current) => ({ ...current, photoUrl: "" }))}
                  >
                    Remove
                  </button>
                )}
              </div>
              <small style={{ color: "#64748b" }}>JPG, PNG, or WebP up to 10 MB.</small>
            </div>
            <label className="phase3-field">
              <span>LinkedIn URL</span>
              <input
                value={form.linkedin}
                onChange={(e) => setForm({ ...form, linkedin: e.target.value })}
                placeholder="https://linkedin.com/in/..."
              />
            </label>
            <label className="phase3-field">
              <span>Session Topics (comma-separated)</span>
              <input
                value={form.topics}
                onChange={(e) => setForm({ ...form, topics: e.target.value })}
                placeholder="AI, Product Strategy, Keynote"
              />
            </label>
            <label className="phase3-field">
              <span>Website</span>
              <input
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                placeholder="https://..."
              />
            </label>
          </div>

          <label className="phase3-field">
            <span>Biography</span>
            <textarea
              rows={3}
              value={form.biography}
              onChange={(e) => setForm({ ...form, biography: e.target.value })}
              placeholder="Short bio for the public event page..."
            />
          </label>

          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={form.isPublished}
              onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
            />
            <span>Show publicly on the event page</span>
          </label>

          <div style={{ display: "flex", gap: 10 }}>
            <button type="submit" className="phase3-button phase3-button-primary" disabled={saving}>
              {saving ? "Saving…" : editingId ? "Save changes" : "Create speaker"}
            </button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <EmptyPanel
          title="No speakers yet"
          description="Add speakers, performers, trainers, or panelists to showcase them on your event page and assign them to sessions."
        />
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))",
            gap: 16,
          }}
        >
          {filtered.map((s) => (
            <article
              key={s._id}
              style={{
                background: "#ffffff",
                border: "1px solid #e5dbd0",
                borderRadius: 16,
                padding: 18,
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                {s.photoUrl ? (
                  <img
                    crossOrigin="use-credentials"
                    src={privateMediaUrl(s.photoUrl)}
                    alt={s.name}
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: "50%",
                      objectFit: "cover",
                      flexShrink: 0,
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: "50%",
                      background: "#171717",
                      color: "#d9ad68",
                      display: "grid",
                      placeItems: "center",
                      fontWeight: 800,
                      fontSize: 18,
                      flexShrink: 0,
                    }}
                  >
                    {s.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <strong style={{ fontSize: 15 }}>{s.name}</strong>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: "2px 8px",
                        borderRadius: 999,
                        background: "#f6f0e8",
                        color: "#171717",
                      }}
                    >
                      {s.role || "SPEAKER"}
                    </span>
                  </div>
                  {(s.designation || s.organization) && (
                    <div style={{ fontSize: 12, color: "#776f70" }}>
                      {[s.designation, s.organization].filter(Boolean).join(" · ")}
                    </div>
                  )}
                </div>
              </div>

              {s.biography && (
                <p style={{ margin: 0, fontSize: 13, color: "#4e4849", lineHeight: 1.5 }}>
                  {s.biography.length > 140 ? `${s.biography.slice(0, 140)}…` : s.biography}
                </p>
              )}

              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, fontSize: 12, color: "#776f70" }}>
                {s.email && (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <Mail size={12} /> {s.email}
                  </span>
                )}
                {s.phone && (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <Phone size={12} /> {s.phone}
                  </span>
                )}
                {s.socialLinks?.website && (
                  <a href={s.socialLinks.website} target="_blank" rel="noreferrer" style={{ color: "#ff684a" }}>
                    <Globe size={12} />
                  </a>
                )}
              </div>

              <div
                style={{
                  marginTop: "auto",
                  paddingTop: 10,
                  borderTop: "1px solid #f0e8de",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span style={{ fontSize: 11, color: s.isPublished === false ? "#b93a25" : "#2f7a4d", fontWeight: 700 }}>
                  {s.isPublished === false ? "Hidden" : "Published"}
                </span>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    className="phase3-button phase3-button-secondary"
                    onClick={() => openEdit(s)}
                  >
                    <Pencil size={13} /> Edit
                  </button>
                  <button
                    type="button"
                    className="phase3-button phase3-button-secondary"
                    onClick={() => void remove(s._id, s.name)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
