import { Suspense } from "react";
import { EventWorkspace } from "@/components/event-workspace";
import { PortalShell } from "@/components/portal-shell";

export default function EventOverviewPage(props: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<div className="phase3-loading">Loading event workspace</div>}><EventContent params={props.params} /></Suspense>;
}
async function EventContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PortalShell portal="organizer" title="Event workspace" eyebrow="EVENT MANAGEMENT"><EventWorkspace id={id} /></PortalShell>;
}
