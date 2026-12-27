"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { EventWizard } from "@/components/event-wizard";
import { ErrorPanel, LoadingPanel, PortalShell } from "@/components/portal-shell";

export function EventEditorPage({ id }: { id: string }) {
  const [event, setEvent] = useState<(Record<string, unknown> & { _id: string }) | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    apiFetch<{ event: Record<string, unknown> & { _id: string } }>(`/events/${id}`).then((result) => setEvent(result.event)).catch((cause) => setError(cause instanceof Error ? cause.message : "Could not load event"));
  }, [id]);
  return <PortalShell portal="organizer" title="Edit event" eyebrow="EVENT BUILDER">{error ? <ErrorPanel message={error} /> : event ? <EventWizard eventId={event._id} initial={event} /> : <LoadingPanel label="Loading event details" />}</PortalShell>;
}
