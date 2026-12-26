import { decryptVerificationToken, generateTicketNumber, type TicketPdfDetails } from "./tickets.js";
import { Event } from "../models/Event.js";
import { Organization } from "../models/Organization.js";
import { User } from "../models/User.js";
import { EventRegistration, Ticket } from "../models/domain.js";

export async function loadTicketDetails(
  ticketId: string,
  customerId?: string,
): Promise<TicketPdfDetails | null> {
  const ticket = await Ticket.findOne({ _id: ticketId }).select(
    "+verificationTokenEncrypted",
  );
  if (!ticket || ticket.status === "REVOKED") return null;
  let ticketNumber = ticket.ticketNumber;
  if (!ticketNumber) {
    const candidate = generateTicketNumber();
    const upgraded = await Ticket.updateOne(
      { _id: ticket._id, ticketNumber: { $exists: false } },
      { $set: { ticketNumber: candidate } },
    );
    if (upgraded.modifiedCount) ticketNumber = candidate;
    else ticketNumber = (await Ticket.findById(ticket._id).select("ticketNumber").lean())?.ticketNumber;
  }
  if (!ticketNumber) return null;
  const [event, organization, registration] = await Promise.all([
    Event.findOne({
      _id: ticket.eventId,
      organizationId: ticket.organizationId,
    }).select("name bannerUrl startsAt endsAt timeZone venue"),
    Organization.findById(ticket.organizationId).select("name email phone"),
    EventRegistration.findOne({
      _id: ticket.registrationId,
      organizationId: ticket.organizationId,
      eventId: ticket.eventId,
      ...(customerId ? { customerId } : {}),
    }).select("registrationCode customerId"),
  ]);
  if (!event || !organization || !registration) return null;
  const customer = await User.findById(registration.customerId).select("name");
  if (!customer) return null;
  return {
    organizationName: organization.name,
    organizationEmail: organization.email,
    organizationPhone: organization.phone,
    eventName: event.name,
    eventBannerUrl: event.bannerUrl,
    customerName: customer.name,
    registrationCode: registration.registrationCode,
    ticketNumber,
    ticketId: String(ticket._id),
    ticketCategory: ticket.categoryName,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    timeZone: event.timeZone,
    venue: event.venue,
    verificationToken: decryptVerificationToken(
      ticket.verificationTokenEncrypted,
    ),
  };
}
