import PublicEventPage from "./public-event-page";

export default async function EventRoute({
  params,
}: {
  params: Promise<{ eventSlug: string }>;
}) {
  const { eventSlug } = await params;
  return <PublicEventPage eventSlug={eventSlug} />;
}
