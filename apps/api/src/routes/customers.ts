import { Router } from "express";
import mongoose, { Types } from "mongoose";
import {
  allowRoles,
  requireAuth,
  type AuthenticatedRequest,
} from "../middleware/auth.js";
import { EventRegistration, Notification, Ticket } from "../models/domain.js";
import { loadTicketDetails } from "../services/ticketDetails.js";
import { createTicketPdf, makeQrPng } from "../services/tickets.js";

const router = Router();
router.use(requireAuth, allowRoles("CUSTOMER"));

router.get("/registrations", async (req: AuthenticatedRequest, res, next) => {
  try {
    const registrations = await EventRegistration.find({
      customerId: req.user!.id,
    })
      .sort({ createdAt: -1 })
      .populate(
        "eventId",
        "name slug description bannerUrl startsAt endsAt timeZone venue locationUrl status",
      )
      .lean();
    const registrationIds = registrations.map(
      (registration: { _id: mongoose.Types.ObjectId }) => registration._id,
    );
    const tickets = await Ticket.find({
      registrationId: { $in: registrationIds },
    })
      .select("registrationId ticketNumber categoryName status issuedAt")
      .lean();
    const ticketByRegistration = new Map(
      tickets.map(
        (ticket: {
          _id: mongoose.Types.ObjectId;
          registrationId: mongoose.Types.ObjectId;
          categoryName: string;
          ticketNumber: string;
          status: string;
          issuedAt: Date;
        }) => [
          String(ticket.registrationId),
          {
            id: String(ticket._id),
            ticketNumber: ticket.ticketNumber,
            categoryName: ticket.categoryName,
            status: ticket.status,
            issuedAt: ticket.issuedAt,
          },
        ],
      ),
    );
    return res.json({
      registrations: registrations.map(
        (registration: {
          _id: mongoose.Types.ObjectId;
          registrationCode: string;
          status: string;
          createdAt: Date;
          eventId: unknown;
        }) => ({
          id: String(registration._id),
          registrationCode: registration.registrationCode,
          status: registration.status,
          registeredAt: registration.createdAt,
          event: registration.eventId,
          ticket: ticketByRegistration.get(String(registration._id)) ?? null,
        }),
      ),
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/notifications", async (req: AuthenticatedRequest, res, next) => {
  try {
    const notifications = await Notification.find({ userId: req.user!.id })
      .sort({ createdAt: -1 })
      .limit(50)
      .select(
        "eventId type channel status scheduledAt sentAt failureCode createdAt",
      )
      .lean();
    return res.json({ notifications });
  } catch (error) {
    return next(error);
  }
});

router.get(
  "/tickets/:ticketId",
  async (req: AuthenticatedRequest, res, next) => {
    const ticketId = req.params.ticketId;
    if (
      typeof ticketId !== "string" ||
      !mongoose.Types.ObjectId.isValid(ticketId)
    )
      return res.status(404).json({ error: "Ticket not found" });
    try {
      const details = await loadTicketDetails(ticketId, req.user!.id);
      if (!details) return res.status(404).json({ error: "Ticket not found" });
      const qr = await makeQrPng(details.verificationToken);
      const { verificationToken: _token, ...publicDetails } = details;
      return res.json({
        ticket: publicDetails,
        qrCodeDataUrl: `data:image/png;base64,${qr.toString("base64")}`,
      });
    } catch (error) {
      return next(error);
    }
  },
);

router.get(
  "/tickets/:ticketId/pdf",
  async (req: AuthenticatedRequest, res, next) => {
    const ticketId = req.params.ticketId;
    if (
      typeof ticketId !== "string" ||
      !mongoose.Types.ObjectId.isValid(ticketId)
    )
      return res.status(404).json({ error: "Ticket not found" });
    try {
      const details = await loadTicketDetails(ticketId, req.user!.id);
      if (!details) return res.status(404).json({ error: "Ticket not found" });
      const pdf = await createTicketPdf(details);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="eventora-${ticketId}.pdf"`,
      );
      res.setHeader("Content-Length", pdf.length);
      return res.send(pdf);
    } catch (error) {
      return next(error);
    }
  },
);

export default router;
