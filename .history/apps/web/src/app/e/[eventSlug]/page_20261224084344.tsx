import PublicEventPage from "./public-event-page";

export const dynamic = 'force-dynamic';

export default async function EventRoute({
  params,
}: {
  params: Promise<{ eventSlug: string }>;
}) {
  const { eventSlug } = await params;
  return <PublicEventPage eventSlug={eventSlug} />;
}
