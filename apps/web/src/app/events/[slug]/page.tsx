import { Suspense } from "react";
import PublicEventPage from "@/app/e/[eventSlug]/public-event-page";

export default function PublicEventRoute(props: { params: Promise<{ slug: string }> }) {
  return <Suspense fallback={<div className="public-loading">Loading event…</div>}><EventContent params={props.params} /></Suspense>;
}
async function EventContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <PublicEventPage eventSlug={slug} />;
}
