"use client";

import { useEffect, useState } from "react";
import { Mail, Users } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ErrorPanel, LoadingPanel, PortalShell, StatusPill } from "@/components/portal-shell";
type Member = { id: string; role: string; user: { name: string; email: string; role: string } | null };
type Session = { activeOrganizationId?: string };
export default function OrganizerTeamPage() {
  const [members, setMembers] = useState<Member[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  useEffect(() => { (async () => { try { const session = await apiFetch<Session>("/auth/portal/session"); if (!session.activeOrganizationId) throw new Error("Select an organization first."); const detail = await apiFetch<{ members: Member[] }>(`/organizations/${session.activeOrganizationId}`); setMembers(detail.members || []); } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load team members"); } finally { setLoading(false); } })(); }, []);
  return <PortalShell portal="organizer" title="Team" eyebrow="ORGANIZATION MEMBERS">{loading ? <LoadingPanel label="Loading organization members" /> : error ? <ErrorPanel message={error} /> : <><div className="phase3-team-intro"><span><Users size={18} /></span><div><h2>People in your workspace</h2><p>Membership and role details for the active organization.</p></div><b>{members.length} member{members.length === 1 ? "" : "s"}</b></div>{members.length ? <div className="phase3-table-wrap"><table className="phase3-table"><thead><tr><th>Member</th><th>Organization role</th><th>Account role</th><th>Contact</th></tr></thead><tbody>{members.map((member) => <tr key={member.id}><td className="phase3-table-name"><span className="phase3-user-cell"><i>{member.user?.name?.slice(0, 1) || "?"}</i>{member.user?.name || "Former member"}</span></td><td><StatusPill status={member.role.replace("ORGANIZATION_", "")} /></td><td>{member.user?.role?.toLowerCase().replaceAll("_", " ") || "—"}</td><td><a className="phase3-email-link" href={`mailto:${member.user?.email}`}><Mail size={13} />{member.user?.email || "—"}</a></td></tr>)}</tbody></table></div> : <div className="phase3-empty"><span className="phase3-empty-icon"><Users size={20} /></span><h3>No active members</h3><p>Organization members appear here as they join your workspace.</p></div>}<div className="phase3-team-note">Team invitations and granular event assignments are available to organization owners and admins.</div></>}</PortalShell>;
}
