import { Suspense } from "react";
import { AdminOrganizationDetail } from "@/components/admin-organization-detail";

export default function AdminOrganizationRoute(props: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<div className="phase3-loading">Loading organization details</div>}><OrganizationContent params={props.params} /></Suspense>;
}
async function OrganizationContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AdminOrganizationDetail id={id} />;
}
