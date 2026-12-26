import { Router } from "express";
import { Types } from "mongoose";
import { allowRoles, requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { Event } from "../models/Event.js";
import { EventRegistration, Notification, Ticket } from "../models/domain.js";
import { loadTicketDetails } from "../services/ticketDetails.js";
import { createTicketPdf, makeQrPng } from "../services/tickets.js";

const router = Router();
router.use(requireAuth, allowRoles("CUSTOMER"));

router.get("/registrations", async (req: AuthenticatedRequest, res, next) => {
  try {
    const registrations = await EventRegistration.find({ customerId: req.user!.id }).sort({ createdAt: -1 }).populate("eventId", "name slug description bannerUrl startsAt endsAt timeZone venue locationUrl status").lean();
    const registrationIds = registrations.map((registration: { _id: Types.ObjectId }) => registration._id);
    const tickets = await Ticket.find({ registrationId: { $in: registrationIds } }).select("registrationId categoryName status issuedAt").lean();
    const ticketByRegistration = new Map(tickets.map((ticket: { _id: Types.ObjectId; registrationId: Types.ObjectId; categoryName: string; status: string; issuedAt: Date }) => [String(ticket.registrationId), { id: String(ticket._id), categoryName: ticket.categoryName, status: ticket.status, issuedAt: ticket.issuedAt }]));
    return res.json({ registrations: registrations.map((registration: { _id: Types.ObjectId; registrationCode: string; status: string; createdAt: Date; eventId: unknown }) => ({ id: String(registration._id), registrationCode: registration.registrationCode, status: registration.status, registeredAt: registration.createdAt, event: registration.eventId, ticket: ticketByRegistration.get(String(registration._id)) ?? null })) });
  } catch (error) { return next(error); }
});

router.get("/notifications", async (req: AuthenticatedRequest, res, next) => {
  try {
    const notifications = await Notification.find({ userId: req.user!.id }).sort({ createdAt: -1 }).limit(50).select("eventId type channel status scheduledAt sentAt failureCode createdAt").lean();
    return res.json({ notifications });
  } catch (error) { return next(error); }
});

router.get("/tickets/:ticketId", async (req: AuthenticatedRequest, res, next) => {
  if (!Types.ObjectId.isValid(req.params.ticketId)) return res.status(404).json({ error: "Ticket not found" });
  try {
    const details = await loadTicketDetails(req.params.ticketId, req.user!.id);
    if (!details) return res.status(404).json({ error: "Ticket not found" });
    const qr = await makeQrPng(details.verificationToken);
    const { verificationToken: _token, ...publicDetails } = details;
    return res.json({ ticket: publicDetails, qrCodeDataUrl: `data:image/png;base64,${qr.toString("base64")}` });
  } catch (error) { return next(error); }
});

router.get("/tickets/:ticketId/pdf", async (req: AuthenticatedRequest, res, next) => {
  if (!Types.ObjectId.isValid(req.params.ticketId)) return res.status(404).json({ error: "Ticket not found" });
  try {
    const details = await loadTicketDetails(req.params.ticketId, req.user!.id);
    if (!details) return res.status(404).json({ error: "Ticket not found" });
    const pdf = await createTicketPdf(details);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="makemypass-${String(req.params.ticketId)}.pdf"`);
    res.setHeader("Content-Length", pdf.length);
    return res.send(pdf);
  } catch (error) { return next(error); }
});

router.get("/events/:eventId", async (req: AuthenticatedRequest, res, next) => {
  if (!Types.ObjectId.isValid(req.params.eventId)) return res.status(404).json({ error: "Event not found" });
  try {
    const registration = await EventRegistration.findOne({ customerId: req.user!.id, eventId: req.params.eventId, status: { $in: ["CONFIRMED", "WAITLISTED", "CANCELLED", "REFUNDED"] } }).sort({ createdAt: -1 }).populate("eventId", "name slug description bannerUrl startsAt endsAt timeZone venue locationUrl status").lean();
    if (!registration) return res.status(404).json({ error: "Registration not found" });
    const ticket = await Ticket.findOne({ registrationId: registration._id }).select("categoryName status issuedAt").lean();
    return res.json({ registration, ticket });
  } catch (error) { return next(error); }
});

export default router;
