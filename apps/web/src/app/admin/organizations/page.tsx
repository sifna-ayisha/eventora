"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, Building2, ChevronLeft, ChevronRight, Plus, Search, Users } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { EmptyPanel, ErrorPanel, LoadingPanel, PortalShell, StatusPill } from "@/components/portal-shell";

type OrganizationRow = { _id: string; name: string; slug: string; description?: string; plan: string; status: string; createdAt: string; city?: string };
type Response = { organizations: OrganizationRow[]; pagination: { page: number; pages: number; total: number } };

export default function AdminOrganizationsPage() {
  const [data, setData] = useState<Response | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    const query = new URLSearchParams({ page: String(page), limit: "12" });
    if (search.trim()) query.set("search", search.trim());
    if (status) query.set("status", status);
    try { setData(await apiFetch<Response>(`/platform/organizations?${query}`)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load organizations"); }
    finally { setLoading(false); }
  }, [page, search, status]);
  useEffect(() => { const timer = window.setTimeout(() => void refresh(), 150); return () => window.clearTimeout(timer); }, [refresh]);
  return <PortalShell portal="admin" title="Organizations" eyebrow="PLATFORM DIRECTORY">
    <div className="phase3-page-action-row"><p>Create and manage organization workspaces from the platform.</p><Link href="/admin/organizations/create" className="phase3-button phase3-button-primary"><Plus size={15} /> Add organization</Link></div>
    <div className="phase3-admin-summary"><span><Building2 size={18} /><b>{data?.pagination.total ?? "—"}</b><small>Organizations</small></span><p>Review and support teams building their events with Eventora.</p></div>
    <div className="phase3-toolbar"><label className="phase3-search"><Search size={15} /><input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search name or workspace URL" /></label><select className="phase3-select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option><option value="ARCHIVED">Archived</option></select></div>
    {loading ? <LoadingPanel label="Loading organizations" /> : error ? <ErrorPanel message={error} retry={() => void refresh()} /> : data?.organizations.length ? <>
      <div className="phase3-card-grid">{data.organizations.map((org) => <Link href={`/admin/organizations/${org._id}`} className="phase3-admin-org-card" key={org._id}><div className="phase3-org-card-top"><span className="phase3-org-card-avatar">{org.name.slice(0, 1).toUpperCase()}</span><StatusPill status={org.status} /></div><h3>{org.name}</h3><p>/{org.slug}{org.city ? ` · ${org.city}` : ""}</p><div><span>{org.plan}</span><span>{new Date(org.createdAt).toLocaleDateString()}</span></div><div className="phase3-org-card-foot"><span><Users size={13} /> Workspace details</span><ArrowUpRight size={14} /></div></Link>)}</div>
      <div className="phase3-pagination"><span>{data.pagination.total} workspaces · Page {page} of {Math.max(1, data.pagination.pages)}</span><div><button disabled={page <= 1} onClick={() => setPage((value) => value - 1)}><ChevronLeft size={15} /></button><button disabled={page >= data.pagination.pages} onClick={() => setPage((value) => value + 1)}><ChevronRight size={15} /></button></div></div>
    </> : <EmptyPanel title="No organizations found" description={search ? "Try a different name or clear your filters." : "New organization workspaces will appear here."} />}
  </PortalShell>;
}
