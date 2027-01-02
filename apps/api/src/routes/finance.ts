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
import { Speaker } from "../models/domain.js";
import { CateringOrder } from "../models/catering.js";
import { GuestCharge } from "../models/guests.js";
import {
  FinanceLedgerEntry,
  SpeakerFee,
  SpeakerPayment,
} from "../models/finance.js";

const router = Router();
const editableRoles = ["ORGANIZATION_ADMIN", "EVENT_MANAGER"] as const;

const paise = z.coerce.number().int().min(0).max(10_000_000_000).optional().default(0);

const feeSchema = z.object({
  professionalFeePaise: paise,
  travelAllowancePaise: paise,
  accommodationPaise: paise,
  otherExpensesPaise: paise,
  notes: z.string().max(1000).optional().default(""),
});

const paymentSchema = z.object({
  amountPaise: z.coerce.number().int().min(1).max(10_000_000_000),
  method: z
    .enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"])
    .optional()
    .default("BANK_TRANSFER"),
  reference: z.string().trim().max(120).optional().default(""),
  notes: z.string().max(500).optional().default(""),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
});

function computeFeeStatus(totalAgreedPaise: number, totalPaidPaise: number) {
  if (totalAgreedPaise <= 0) return totalPaidPaise > 0 ? "PAID" : "UNPAID";
  if (totalPaidPaise <= 0) return "UNPAID";
  if (totalPaidPaise >= totalAgreedPaise) return "PAID";
  return "PARTIALLY_PAID";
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
  "/:eventId/speakers/fees",
  allowRoles("ORGANIZATION_ADMIN", "EVENT_MANAGER"),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });

      const [fees, payments] = await Promise.all([
        SpeakerFee.find({
          organizationId: req.user!.organizationId,
          eventId: event._id,
        })
          .populate("speakerId", "name role designation")
          .lean(),
        SpeakerPayment.find({
          organizationId: req.user!.organizationId,
          eventId: event._id,
        })
          .sort({ paidAt: -1 })
          .lean(),
      ]);

      const totals = fees.reduce(
        (acc, f) => {
          acc.totalAgreedPaise += Number(f.totalAgreedPaise) || 0;
          acc.totalPaidPaise += Number(f.totalPaidPaise) || 0;
          acc.totalRemainingPaise += Number(f.remainingPaise) || 0;
          return acc;
        },
        { totalAgreedPaise: 0, totalPaidPaise: 0, totalRemainingPaise: 0 },
      );

      return res.json({ fees, payments, totals });
    } catch (error) {
      return next(error);
    }
  },
);

router.put(
  "/:eventId/speakers/:speakerId/fee",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = feeSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });
      if (!Types.ObjectId.isValid(String(req.params.speakerId)))
        return res.status(404).json({ error: "Speaker not found" });

      const speaker = await Speaker.findOne({
        _id: req.params.speakerId,
        organizationId: req.user!.organizationId,
        eventId: event._id,
      })
        .select("_id name")
        .lean();
      if (!speaker) return res.status(404).json({ error: "Speaker not found" });

      const existing = await SpeakerFee.findOne({
        organizationId: req.user!.organizationId,
        eventId: event._id,
        speakerId: speaker._id,
      }).lean();

      const totalPaidPaise = existing ? Number(existing.totalPaidPaise) || 0 : 0;
      const totalAgreedPaise =
        parsed.data.professionalFeePaise +
        parsed.data.travelAllowancePaise +
        parsed.data.accommodationPaise +
        parsed.data.otherExpensesPaise;
      const remainingPaise = Math.max(0, totalAgreedPaise - totalPaidPaise);
      const paymentStatus = computeFeeStatus(totalAgreedPaise, totalPaidPaise);

      const fee = await SpeakerFee.findOneAndUpdate(
        {
          organizationId: req.user!.organizationId,
          eventId: event._id,
          speakerId: speaker._id,
        },
        {
          $set: {
            ...parsed.data,
            totalAgreedPaise,
            remainingPaise,
            paymentStatus,
            updatedBy: req.user!.id,
          },
          $setOnInsert: {
            organizationId: req.user!.organizationId,
            eventId: event._id,
            speakerId: speaker._id,
            totalPaidPaise: 0,
          },
        },
        { upsert: true, new: true },
      ).lean();

      return res.json({ fee });
    } catch (error) {
      return next(error);
    }
  },
);

router.post(
  "/:eventId/speakers/:speakerId/payments",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = paymentSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });
      if (!Types.ObjectId.isValid(String(req.params.speakerId)))
        return res.status(404).json({ error: "Speaker not found" });

      const speaker = await Speaker.findOne({
        _id: req.params.speakerId,
        organizationId: req.user!.organizationId,
        eventId: event._id,
      })
        .select("_id name")
        .lean();
      if (!speaker) return res.status(404).json({ error: "Speaker not found" });

      const idempotencyKey =
        parsed.data.idempotencyKey || crypto.randomUUID();
      const existingPayment = await SpeakerPayment.findOne({ idempotencyKey }).lean();
      if (existingPayment) {
        const fee = await SpeakerFee.findById(existingPayment.speakerFeeId).lean();
        return res.status(200).json({ payment: existingPayment, fee, duplicate: true });
      }

      const fee = await SpeakerFee.findOne({
        organizationId: req.user!.organizationId,
        eventId: event._id,
        speakerId: speaker._id,
      });
      if (!fee) {
        return res.status(400).json({
          error: "Set speaker agreed fee details before recording a payment.",
        });
      }

      const receiptNumber = `SPK-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
      const payment = await SpeakerPayment.create({
        organizationId: req.user!.organizationId,
        eventId: event._id,
        speakerId: speaker._id,
        speakerFeeId: fee._id,
        receiptNumber,
        idempotencyKey,
        amountPaise: parsed.data.amountPaise,
        method: parsed.data.method,
        reference: parsed.data.reference,
        notes: parsed.data.notes,
        recordedBy: req.user!.id,
      });

      fee.totalPaidPaise += parsed.data.amountPaise;
      fee.remainingPaise = Math.max(0, fee.totalAgreedPaise - fee.totalPaidPaise);
      fee.paymentStatus = computeFeeStatus(fee.totalAgreedPaise, fee.totalPaidPaise);
      fee.updatedBy = new Types.ObjectId(req.user!.id);
      await fee.save();

      await FinanceLedgerEntry.updateOne(
        { idempotencyKey: `speaker-pay:${idempotencyKey}` },
        {
          $setOnInsert: {
            organizationId: req.user!.organizationId,
            eventId: event._id,
            type: "EXPENSE",
            category: "Speaker Payments",
            sourceType: "SPEAKER_PAYMENT",
            sourceId: String(payment._id),
            idempotencyKey: `speaker-pay:${idempotencyKey}`,
            amountPaise: parsed.data.amountPaise,
            description: `Speaker payment to ${speaker.name} (${receiptNumber})`,
            reference: parsed.data.reference || receiptNumber,
            recordedBy: req.user!.id,
          },
        },
        { upsert: true },
      );

      return res.status(201).json({ payment, fee });
    } catch (error) {
      return next(error);
    }
  },
);

router.get(
  "/:eventId/finance/summary",
  allowRoles("ORGANIZATION_ADMIN", "EVENT_MANAGER"),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });

      const [guests, speakerFees, cateringOrders, ledger] = await Promise.all([
        GuestCharge.find({
          organizationId: req.user!.organizationId,
          eventId: event._id,
          isActive: true,
        }).lean(),
        SpeakerFee.find({
          organizationId: req.user!.organizationId,
          eventId: event._id,
        }).lean(),
        CateringOrder.find({
          organizationId: req.user!.organizationId,
          eventId: event._id,
          isActive: true,
        }).lean(),
        FinanceLedgerEntry.find({
          organizationId: req.user!.organizationId,
          eventId: event._id,
        })
          .sort({ occurredAt: -1 })
          .limit(100)
          .lean(),
      ]);

      const guestDuePaise = guests.reduce((s, g) => s + (Number(g.totalDuePaise) || 0), 0);
      const guestCollectedPaise = guests.reduce((s, g) => s + (Number(g.amountPaidPaise) || 0), 0);
      const guestOutstandingPaise = guests.reduce((s, g) => s + (Number(g.balanceDuePaise) || 0), 0);

      const speakerCommittedPaise = speakerFees.reduce((s, f) => s + (Number(f.totalAgreedPaise) || 0), 0);
      const speakerPaidPaise = speakerFees.reduce((s, f) => s + (Number(f.totalPaidPaise) || 0), 0);
      const speakerOutstandingPaise = speakerFees.reduce((s, f) => s + (Number(f.remainingPaise) || 0), 0);

      const cateringCommittedPaise = cateringOrders.reduce((s, c) => s + (Number(c.totalCostPaise) || 0), 0);
      const cateringPaidPaise = cateringOrders.reduce((s, c) => s + (Number(c.advancePaidPaise) || 0), 0);

      const totalRevenuePaise = guestDuePaise;
      const totalCollectedPaise = guestCollectedPaise;
      const totalExpensesCommittedPaise = speakerCommittedPaise + cateringCommittedPaise;
      const totalExpensesPaidPaise = speakerPaidPaise + cateringPaidPaise;

      return res.json({
        summary: {
          totalRevenuePaise,
          totalCollectedPaise,
          outstandingGuestPaymentsPaise: guestOutstandingPaise,
          speakerCommittedPaise,
          speakerPaidPaise,
          speakerOutstandingPaise,
          cateringCommittedPaise,
          cateringPaidPaise,
          totalExpensesCommittedPaise,
          totalExpensesPaidPaise,
          outstandingExpensesPaise: Math.max(0, totalExpensesCommittedPaise - totalExpensesPaidPaise),
          estimatedProfitPaise: totalRevenuePaise - totalExpensesCommittedPaise,
          actualProfitPaise: totalCollectedPaise - totalExpensesPaidPaise,
        },
        ledger,
      });
    } catch (error) {
      return next(error);
    }
  },
);

export default router;
