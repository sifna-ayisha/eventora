import type { TicketPdfDetails } from "./tickets.js";
import { createTicketPdf } from "./tickets.js";

export async function sendRegistrationConfirmation(
  to: string,
  ticket: TicketPdfDetails,
) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) throw new Error("EMAIL_PROVIDER_NOT_CONFIGURED");
  const pdf = await createTicketPdf(ticket);
  const startsAt = new Intl.DateTimeFormat("en-US", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: ticket.timeZone,
  }).format(ticket.startsAt);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: `Your ticket for ${ticket.eventName}`,
      html: `<h1>You’re registered</h1><p>Hello ${escapeHtml(ticket.customerName)},</p><p>Your registration for <strong>${escapeHtml(ticket.eventName)}</strong> is confirmed.</p><p>${escapeHtml(startsAt)}<br>${escapeHtml(ticket.venue || "Venue details on your ticket")}</p><p>Registration ID: ${escapeHtml(ticket.registrationCode)}</p><p>Your digital ticket is attached as a PDF.</p>`,
      attachments: [
        {
          filename: `makemypass-${ticket.ticketId}.pdf`,
          content: pdf.toString("base64"),
        },
      ],
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await response.json()) as { id?: string; message?: string };
  if (!response.ok)
    throw new Error(
      `EMAIL_PROVIDER_${response.status}: ${body.message || "Delivery failed"}`,
    );
  return body.id ?? "accepted";
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ]!,
  );
}
