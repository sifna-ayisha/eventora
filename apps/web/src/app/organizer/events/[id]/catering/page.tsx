import { Suspense } from "react";
import { EventWorkspace } from "@/components/event-workspace";
import { PortalShell } from "@/components/portal-shell";

export default function EventCateringPage(props: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="phase3-loading">Loading menu and catering</div>}>
      <EventContent params={props.params} />
    </Suspense>
  );
}

async function EventContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <PortalShell portal="organizer" title="Menu & Catering" eyebrow="EVENT OPERATIONS">
      <EventWorkspace id={id} tab="catering" />
    </PortalShell>
  );
}
