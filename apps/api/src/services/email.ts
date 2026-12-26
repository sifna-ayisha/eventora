import type { TicketPdfDetails } from "./tickets.js";
import { createTicketPdf, makeQrPng } from "./tickets.js";

export async function sendRegistrationConfirmation(
  to: string,
  ticket: TicketPdfDetails,
) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) throw new Error("EMAIL_PROVIDER_NOT_CONFIGURED");
  const pdf = await createTicketPdf(ticket);
  const qr = await makeQrPng(ticket.verificationToken);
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
      html: `<div style="font-family:Arial,sans-serif;color:#211B26"><h1 style="color:#B93A25">You’re registered</h1><p>Hello ${escapeHtml(ticket.customerName)},</p><p>Your registration for <strong>${escapeHtml(ticket.eventName)}</strong> is confirmed.</p><p>${escapeHtml(startsAt)}<br>${escapeHtml(ticket.venue || "Venue details on your ticket")}</p><p>Registration ID: <strong>${escapeHtml(ticket.registrationCode)}</strong><br>Ticket number: <strong>${escapeHtml(ticket.ticketNumber)}</strong></p><p>Show this QR code at entry:</p><img width="180" height="180" alt="Secure ticket check-in QR code" src="cid:eventora-ticket-qr"/><p>The full digital ticket is attached as a PDF.</p></div>`,
      attachments: [
        {
          filename: `eventora-${ticket.ticketNumber}.pdf`,
          content: pdf.toString("base64"),
        },
        {
          filename: `eventora-${ticket.ticketNumber}.png`,
          content: qr.toString("base64"),
          content_id: "eventora-ticket-qr",
        },
      ],
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await response.json().catch(() => null)) as
    | { id?: string; message?: string }
    | null;
  if (!response.ok)
    throw new Error(
      `EMAIL_PROVIDER_${response.status}: ${body?.message || "Delivery failed"}`,
    );
  return body?.id ?? "accepted";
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
