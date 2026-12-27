import { Suspense } from "react";
import { EventEditorPage } from "@/components/event-editor-page";

export default function EditEventRoute(props: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<div className="phase3-loading">Loading event editor</div>}><EventEditorContent params={props.params} /></Suspense>;
}
async function EventEditorContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EventEditorPage id={id} />;
}
