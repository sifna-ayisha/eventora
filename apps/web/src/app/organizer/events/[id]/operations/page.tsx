import { Suspense } from "react";
import { EventWorkspace } from "@/components/event-workspace";
import { PortalShell } from "@/components/portal-shell";

export default function EventOperationsPage(props: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="phase3-loading">Loading operations</div>}>
      <EventContent params={props.params} />
    </Suspense>
  );
}

async function EventContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <PortalShell portal="organizer" title="Operations" eyebrow="EVENT MANAGEMENT">
      <EventWorkspace id={id} tab="operations" />
    </PortalShell>
  );
}
