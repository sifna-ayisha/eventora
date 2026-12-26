import { Suspense } from "react";
import PublicEventPage from "./public-event-page";

export const dynamic = 'force-dynamic';

export default function EventRoute(props: { params: Promise<{ eventSlug: string }> }) {
  return <Suspense fallback={<div className="public-loading">Loading event…</div>}><EventContent params={props.params}/></Suspense>;
}
async function EventContent({ params }: { params: Promise<{ eventSlug: string }> }) {
  const { eventSlug } = await params;
  return <PublicEventPage eventSlug={eventSlug} />;
}
