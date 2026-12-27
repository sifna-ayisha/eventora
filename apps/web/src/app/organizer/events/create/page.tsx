import { PortalShell } from "@/components/portal-shell";
import { EventWizard } from "@/components/event-wizard";

export default function CreateEventPage() {
  return <PortalShell portal="organizer" title="Create event" eyebrow="EVENT BUILDER"><EventWizard /></PortalShell>;
}
