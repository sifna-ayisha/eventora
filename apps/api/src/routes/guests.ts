import crypto from "node:crypto";
import { Router } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import {
  allowRoles,
  requireAuth,
  requireOrganization,
  type AuthenticatedRequest,
} from "../middleware/auth.js";
import { Event } from "../models/Event.js";
import {
  GUEST_CATEGORIES,
  GuestCharge,
  GuestPayment,
} from "../models/guests.js";

const router = Router();
const editableRoles = ["ORGANIZATION_ADMIN", "EVENT_MANAGER"] as const;

const paise = z.coerce.number().int().min(0).max(10_000_000_000).optional().default(0);

const guestSchema = z.object({
  name: z.string().trim().min(1).max(160),
  phone: z.string().trim().max(40).optional().default(""),
  email: z.string().trim().email().or(z.literal("")).optional().default(""),
  category: z.enum(GUEST_CATEGORIES).optional().default("GENERAL"),
  accompanyingPersons: z.coerce.number().int().min(0).max(100).optional().default(0),
  ticketType: z.string().trim().max(100).optional().default(""),
  specialRequirements: z.string().max(500).optional().default(""),
  notes: z.string().max(1000).optional().default(""),
  registrationFeePaise: paise,
  additionalPersonChargesPaise: paise,
  foodChargesPaise: paise,
  accommodationChargesPaise: paise,
  transportChargesPaise: paise,
  specialServiceChargesPaise: paise,
  customChargesPaise: paise,
  discountPaise: paise,
});

const guestPatchSchema = guestSchema.partial();

const paymentSchema = z.object({
  amountPaise: z.coerce.number().int().min(1).max(10_000_000_000),
  method: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"]).optional().default("UPI"),
  reference: z.string().trim().max(120).optional().default(""),
  notes: z.string().max(500).optional().default(""),
});

function computeGuestTotals(input: {
  category: string;
  registrationFeePaise: number;
  additionalPersonChargesPaise: number;
  foodChargesPaise: number;
  accommodationChargesPaise: number;
  transportChargesPaise: number;
  specialServiceChargesPaise: number;
  customChargesPaise: number;
  discountPaise: number;
  amountPaidPaise: number;
}) {
  const gross =
    input.registrationFeePaise +
    input.additionalPersonChargesPaise +
    input.foodChargesPaise +
    input.accommodationChargesPaise +
    input.transportChargesPaise +
    input.specialServiceChargesPaise +
    input.customChargesPaise;
  const totalDuePaise = Math.max(0, gross - input.discountPaise);
  const balanceDuePaise = Math.max(0, totalDuePaise - input.amountPaidPaise);

  let paymentStatus: string = "FREE";
  if (input.category === "COMPLIMENTARY") {
    paymentStatus = "COMPLIMENTARY";
  } else if (totalDuePaise === 0) {
    paymentStatus = "FREE";
  } else if (input.amountPaidPaise <= 0) {
    paymentStatus = "UNPAID";
  } else if (input.amountPaidPaise >= totalDuePaise) {
    paymentStatus = "PAID";
  } else {
    paymentStatus = "PARTIALLY_PAID";
  }

  return { totalDuePaise, balanceDuePaise, paymentStatus };
}

async function ensureEventOwned(req: AuthenticatedRequest, eventId: string) {
  if (!Types.ObjectId.isValid(eventId)) return null;
  return Event.findOne({
    _id: eventId,
    organizationId: req.user!.organizationId,
  })
    .select("_id name")
    .lean();
}

router.use(requireAuth, requireOrganization);

router.get(
  "/:eventId/guests",
  allowRoles("ORGANIZATION_ADMIN", "EVENT_MANAGER", "VOLUNTEER"),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });

      const guests = await GuestCharge.find({
        organizationId: req.user!.organizationId,
        eventId: event._id,
        isActive: true,
      })
        .sort({ createdAt: -1 })
        .lean();

      const summary = guests.reduce(
        (acc, g) => {
          acc.totalGuests += 1 + (Number(g.accompanyingPersons) || 0);
          acc.totalChargesPaise += Number(g.totalDuePaise) || 0;
          acc.totalCollectedPaise += Number(g.amountPaidPaise) || 0;
          acc.totalBalanceDuePaise += Number(g.balanceDuePaise) || 0;
          return acc;
        },
        {
          totalGuests: 0,
          totalChargesPaise: 0,
          totalCollectedPaise: 0,
          totalBalanceDuePaise: 0,
        },
      );

      return res.json({ guests, summary });
    } catch (error) {
      return next(error);
    }
  },
);

router.post(
  "/:eventId/guests",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = guestSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });

      const totals = computeGuestTotals({
        ...parsed.data,
        amountPaidPaise: 0,
      });
      const invoiceNumber = `INV-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

      const guest = await GuestCharge.create({
        ...parsed.data,
        ...totals,
        invoiceNumber,
        amountPaidPaise: 0,
        organizationId: req.user!.organizationId,
        eventId: event._id,
        createdBy: req.user!.id,
        updatedBy: req.user!.id,
      });

      return res.status(201).json({ guest });
    } catch (error) {
      return next(error);
    }
  },
);

router.patch(
  "/:eventId/guests/:guestId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = guestPatchSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });
      if (!Types.ObjectId.isValid(String(req.params.guestId)))
        return res.status(404).json({ error: "Guest not found" });

      const existing = await GuestCharge.findOne({
        _id: req.params.guestId,
        organizationId: req.user!.organizationId,
        eventId: event._id,
        isActive: true,
      });
      if (!existing) return res.status(404).json({ error: "Guest not found" });

      Object.assign(existing, parsed.data);
      const totals = computeGuestTotals({
        category: existing.category,
        registrationFeePaise: existing.registrationFeePaise,
        additionalPersonChargesPaise: existing.additionalPersonChargesPaise,
        foodChargesPaise: existing.foodChargesPaise,
        accommodationChargesPaise: existing.accommodationChargesPaise,
        transportChargesPaise: existing.transportChargesPaise,
        specialServiceChargesPaise: existing.specialServiceChargesPaise,
        customChargesPaise: existing.customChargesPaise,
        discountPaise: existing.discountPaise,
        amountPaidPaise: existing.amountPaidPaise,
      });
      Object.assign(existing, totals);
      existing.updatedBy = new Types.ObjectId(req.user!.id);
      await existing.save();

      return res.json({ guest: existing });
    } catch (error) {
      return next(error);
    }
  },
);

router.post(
  "/:eventId/guests/:guestId/payments",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = paymentSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });
      if (!Types.ObjectId.isValid(String(req.params.guestId)))
        return res.status(404).json({ error: "Guest not found" });

      const guest = await GuestCharge.findOne({
        _id: req.params.guestId,
        organizationId: req.user!.organizationId,
        eventId: event._id,
        isActive: true,
      });
      if (!guest) return res.status(404).json({ error: "Guest not found" });

      const receiptNumber = `RCP-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
      const payment = await GuestPayment.create({
        organizationId: req.user!.organizationId,
        eventId: event._id,
        guestChargeId: guest._id,
        receiptNumber,
        amountPaise: parsed.data.amountPaise,
        method: parsed.data.method,
        reference: parsed.data.reference,
        notes: parsed.data.notes,
        recordedBy: req.user!.id,
      });

      guest.amountPaidPaise += parsed.data.amountPaise;
      const totals = computeGuestTotals({
        category: guest.category,
        registrationFeePaise: guest.registrationFeePaise,
        additionalPersonChargesPaise: guest.additionalPersonChargesPaise,
        foodChargesPaise: guest.foodChargesPaise,
        accommodationChargesPaise: guest.accommodationChargesPaise,
        transportChargesPaise: guest.transportChargesPaise,
        specialServiceChargesPaise: guest.specialServiceChargesPaise,
        customChargesPaise: guest.customChargesPaise,
        discountPaise: guest.discountPaise,
        amountPaidPaise: guest.amountPaidPaise,
      });
      Object.assign(guest, totals);
      guest.updatedBy = new Types.ObjectId(req.user!.id);
      await guest.save();

      return res.status(201).json({ payment, guest });
    } catch (error) {
      return next(error);
    }
  },
);

router.delete(
  "/:eventId/guests/:guestId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });
      if (!Types.ObjectId.isValid(String(req.params.guestId)))
        return res.status(404).json({ error: "Guest not found" });

      const updated = await GuestCharge.findOneAndUpdate(
        {
          _id: req.params.guestId,
          organizationId: req.user!.organizationId,
          eventId: event._id,
          isActive: true,
        },
        { $set: { isActive: false, updatedBy: req.user!.id } },
        { new: true },
      ).lean();
      if (!updated) return res.status(404).json({ error: "Guest not found" });

      return res.json({ ok: true });
    } catch (error) {
      return next(error);
    }
  },
);

export default router;
