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
import { User } from "../models/User.js";
import {
  FinancialAuditLog,
  OrganizerEarning,
  OrganizerPaymentAccount,
  PaymentOrder,
  PaymentTransaction,
  PlatformCommission,
  WebhookEvent,
} from "../models/payments.js";
import {
  calculateCommission,
  resolveCommissionRule,
} from "../services/payments/commission.js";
import { paymentGateway } from "../services/payments/cashfree.js";

const router = Router();

const onboardingSchema = z.object({
  businessName: z.string().trim().min(2).max(160),
  businessEmail: z.string().trim().email().max(254),
  phone: z.string().trim().min(7).max(40),
  businessType: z.string().trim().max(80).optional().default("INDIVIDUAL"),
  panLast4: z.string().trim().max(4).optional().default(""),
  bankAccountLast4: z.string().trim().max(4).optional().default(""),
  ifscCode: z.string().trim().max(20).optional().default(""),
  gatewayVendorId: z.string().trim().max(120).optional().default(""),
});

const commissionRuleSchema = z.object({
  scope: z.enum(["DEFAULT", "ORGANIZATION", "EVENT"]),
  organizationId: z.string().optional().nullable(),
  eventId: z.string().optional().nullable(),
  percentageBps: z.coerce.number().int().min(0).max(10000),
  fixedFeePaise: z.coerce.number().int().min(0).max(10_000_000).optional().default(0),
  minCommissionPaise: z.coerce.number().int().min(0).max(10_000_000).optional().default(0),
  maxCommissionPaise: z.coerce.number().int().min(0).max(100_000_000).nullable().optional().default(null),
});

const createOrderSchema = z.object({
  eventId: z.string().refine((v) => Types.ObjectId.isValid(v), "Invalid event ID"),
  ticketCategoryId: z.string().refine((v) => Types.ObjectId.isValid(v), "Invalid ticket category ID"),
  quantity: z.coerce.number().int().min(1).max(100),
  termsAccepted: z.literal(true),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
});

// --- Public Webhook (Signature Verified + Idempotent) ---
router.post("/webhooks/cashfree", async (req, res, next) => {
  try {
    const rawBody = JSON.stringify(req.body ?? {});
    const timestamp = req.header("x-webhook-timestamp");
    const signature = req.header("x-webhook-signature");
    const verified = paymentGateway.verifyWebhookSignature(
      rawBody,
      timestamp,
      signature,
    );

    const payload = (req.body ?? {}) as {
      type?: string;
      data?: {
        order?: { order_id?: string; order_amount?: number };
        payment?: {
          cf_payment_id?: string | number;
          payment_status?: string;
          payment_amount?: number;
          payment_group?: string;
        };
      };
    };

    const eventType = payload.type || "UNKNOWN";
    const gatewayOrderId = payload.data?.order?.order_id || "";
    const gatewayPaymentId = String(payload.data?.payment?.cf_payment_id || "");
    const eventId = `${eventType}:${gatewayOrderId}:${gatewayPaymentId || timestamp || "na"}`;

    if (!verified) {
      await WebhookEvent.updateOne(
        { eventId },
        {
          $setOnInsert: {
            gateway: "CASHFREE",
            eventId,
            eventType,
            signatureVerified: false,
            processed: false,
            processingError: "Invalid webhook signature",
          },
        },
        { upsert: true },
      );
      return res.status(401).json({ error: "Invalid webhook signature" });
    }

    const existingEvent = await WebhookEvent.findOne({ eventId }).lean();
    if (existingEvent?.processed) {
      return res.status(200).json({ ok: true, duplicate: true });
    }

    await WebhookEvent.updateOne(
      { eventId },
      {
        $setOnInsert: {
          gateway: "CASHFREE",
          eventId,
          eventType,
          signatureVerified: true,
          processed: false,
        },
      },
      { upsert: true },
    );

    if (gatewayOrderId && eventType === "PAYMENT_SUCCESS_WEBHOOK") {
      const order = await PaymentOrder.findOne({ gatewayOrderId });
      if (order && order.status !== "PAID") {
        order.status = "PAID";
        order.paidAt = new Date();
        await order.save();

        if (gatewayPaymentId) {
          await PaymentTransaction.updateOne(
            { gatewayPaymentId },
            {
              $setOnInsert: {
                organizationId: order.organizationId,
                eventId: order.eventId,
                orderId: order._id,
                gateway: "CASHFREE",
                gatewayPaymentId,
                amountPaise: order.grossAmountPaise,
                method: payload.data?.payment?.payment_group || "",
                status: "SUCCESS",
                verifiedAt: new Date(),
              },
            },
            { upsert: true },
          );
        }

        const account = await OrganizerPaymentAccount.findOne({
          organizationId: order.organizationId,
        })
          .select("status")
          .lean();

        await OrganizerEarning.updateOne(
          { orderId: order._id },
          {
            $setOnInsert: {
              organizationId: order.organizationId,
              eventId: order.eventId,
              orderId: order._id,
              grossAmountPaise: order.grossAmountPaise,
              commissionPaise: order.commissionPaise,
              gatewayFeePaise: order.gatewayFeePaise,
              taxPaise: order.taxPaise,
              organizerPayablePaise: order.organizerPayablePaise,
              settlementStatus:
                account?.status === "VERIFIED" ? "PENDING" : "ON_HOLD",
            },
          },
          { upsert: true },
        );

        await FinancialAuditLog.create({
          organizationId: order.organizationId,
          action: "PAYMENT_VERIFIED_WEBHOOK",
          resourceType: "PaymentOrder",
          resourceId: String(order._id),
          metadata: { gatewayOrderId, gatewayPaymentId },
        });
      }
    }

    await WebhookEvent.updateOne(
      { eventId },
      { $set: { processed: true, processedAt: new Date() } },
    );

    return res.status(200).json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

// --- Customer Checkout: Create Payment Order ---
router.post(
  "/orders",
  requireAuth,
  allowRoles("CUSTOMER"),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await Event.findOne({
        _id: parsed.data.eventId,
        status: "PUBLISHED",
      }).lean();
      if (!event) return res.status(404).json({ error: "Event not found" });

      const ticket = (
        event.ticketCategories as Array<{
          _id: Types.ObjectId;
          name: string;
          price: number;
        }>
      ).find((item) => String(item._id) === parsed.data.ticketCategoryId);
      if (!ticket)
        return res.status(404).json({ error: "Ticket category not found" });

      const unitPricePaise = Math.max(0, Math.round((Number(ticket.price) || 0) * 100));
      const grossAmountPaise = unitPricePaise * parsed.data.quantity;
      if (grossAmountPaise <= 0) {
        return res.status(400).json({
          error: "Free tickets do not require a payment order. Register directly.",
        });
      }

      const idempotencyKey =
        parsed.data.idempotencyKey || crypto.randomUUID();
      const existingOrder = await PaymentOrder.findOne({ idempotencyKey }).lean();
      if (existingOrder) {
        return res.status(200).json({ order: existingOrder, duplicate: true });
      }

      const rule = await resolveCommissionRule(
        String(event.organizationId),
        String(event._id),
      );
      const breakdown = calculateCommission(grossAmountPaise, rule);

      const gatewayOrderId = `evt_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
      const customer = await User.findById(req.user!.id)
        .select("name email phone")
        .lean();
      const vendorAccount = await OrganizerPaymentAccount.findOne({
        organizationId: event.organizationId,
        status: "VERIFIED",
      })
        .select("gatewayVendorId")
        .lean();

      const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000";
      const apiOrigin = process.env.API_PUBLIC_URL ?? "http://localhost:4000";

      const gatewayOrder = await paymentGateway.createOrder({
        orderId: gatewayOrderId,
        amountPaise: grossAmountPaise,
        currency: "INR",
        customerId: req.user!.id,
        customerName: customer?.name || "Customer",
        customerEmail: customer?.email || "customer@eventora.local",
        customerPhone: customer?.phone || "9999999999",
        returnUrl: `${webOrigin}/events/${event.slug}?order_id=${gatewayOrderId}`,
        notifyUrl: `${apiOrigin}/api/v1/payments/webhooks/cashfree`,
        vendorSplits: vendorAccount?.gatewayVendorId
          ? [
              {
                vendorId: vendorAccount.gatewayVendorId,
                amountPaise: breakdown.organizerPayablePaise,
              },
            ]
          : undefined,
      });

      const order = await PaymentOrder.create({
        organizationId: event.organizationId,
        eventId: event._id,
        customerId: req.user!.id,
        ticketCategoryId: ticket._id,
        ticketCategoryName: ticket.name,
        quantity: parsed.data.quantity,
        unitPricePaise,
        grossAmountPaise: breakdown.grossAmountPaise,
        commissionPaise: breakdown.commissionPaise,
        organizerPayablePaise: breakdown.organizerPayablePaise,
        currency: "INR",
        gateway: paymentGateway.name,
        gatewayOrderId: gatewayOrder.gatewayOrderId,
        paymentSessionId: gatewayOrder.paymentSessionId,
        idempotencyKey,
        status: "PENDING",
        termsAcceptedAt: new Date(),
      });

      await FinancialAuditLog.create({
        organizationId: event.organizationId,
        actorId: req.user!.id,
        action: "PAYMENT_ORDER_CREATED",
        resourceType: "PaymentOrder",
        resourceId: String(order._id),
        metadata: { gatewayOrderId, grossAmountPaise },
      });

      return res.status(201).json({ order });
    } catch (error) {
      return next(error);
    }
  },
);

// --- Organizer Onboarding & Earnings ---
router.get(
  "/account",
  requireAuth,
  requireOrganization,
  allowRoles("ORGANIZATION_ADMIN", "EVENT_MANAGER"),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const account = await OrganizerPaymentAccount.findOne({
        organizationId: req.user!.organizationId,
      }).lean();
      return res.json({ account: account || null });
    } catch (error) {
      return next(error);
    }
  },
);

router.put(
  "/account",
  requireAuth,
  requireOrganization,
  allowRoles("ORGANIZATION_ADMIN"),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = onboardingSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const account = await OrganizerPaymentAccount.findOneAndUpdate(
        { organizationId: req.user!.organizationId },
        {
          $set: {
            ...parsed.data,
            status: "PENDING",
            updatedBy: req.user!.id,
          },
          $setOnInsert: {
            organizationId: req.user!.organizationId,
            gateway: "CASHFREE",
          },
        },
        { upsert: true, new: true },
      ).lean();

      await FinancialAuditLog.create({
        organizationId: req.user!.organizationId,
        actorId: req.user!.id,
        action: "PAYMENT_ACCOUNT_UPDATED",
        resourceType: "OrganizerPaymentAccount",
        resourceId: String(account._id),
      });

      return res.json({ account });
    } catch (error) {
      return next(error);
    }
  },
);

router.get(
  "/earnings",
  requireAuth,
  requireOrganization,
  allowRoles("ORGANIZATION_ADMIN", "EVENT_MANAGER"),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const earnings = await OrganizerEarning.find({
        organizationId: req.user!.organizationId,
      })
        .sort({ createdAt: -1 })
        .limit(200)
        .lean();

      const summary = earnings.reduce(
        (acc, row) => {
          acc.grossRevenuePaise += Number(row.grossAmountPaise) || 0;
          acc.commissionPaise += Number(row.commissionPaise) || 0;
          acc.gatewayFeePaise += Number(row.gatewayFeePaise) || 0;
          acc.refundDeductionPaise += Number(row.refundDeductionPaise) || 0;
          acc.netEarningsPaise += Number(row.organizerPayablePaise) || 0;
          if (row.settlementStatus === "COMPLETED") {
            acc.completedSettlementsPaise += Number(row.organizerPayablePaise) || 0;
          } else if (row.settlementStatus === "FAILED") {
            acc.failedSettlementsPaise += Number(row.organizerPayablePaise) || 0;
          } else {
            acc.pendingSettlementsPaise += Number(row.organizerPayablePaise) || 0;
          }
          return acc;
        },
        {
          grossRevenuePaise: 0,
          commissionPaise: 0,
          gatewayFeePaise: 0,
          refundDeductionPaise: 0,
          netEarningsPaise: 0,
          pendingSettlementsPaise: 0,
          completedSettlementsPaise: 0,
          failedSettlementsPaise: 0,
        },
      );

      return res.json({ earnings, summary });
    } catch (error) {
      return next(error);
    }
  },
);

// --- Platform Admin ---
router.get(
  "/admin/overview",
  requireAuth,
  allowRoles("SUPER_ADMIN"),
  async (_req, res, next) => {
    try {
      const [commissions, accounts, orders] = await Promise.all([
        PlatformCommission.find({ isActive: true }).sort({ scope: 1 }).lean(),
        OrganizerPaymentAccount.find().sort({ updatedAt: -1 }).limit(100).lean(),
        PaymentOrder.find({ status: "PAID" }).sort({ paidAt: -1 }).limit(100).lean(),
      ]);

      const totals = orders.reduce(
        (acc, order) => {
          acc.grossVolumePaise += Number(order.grossAmountPaise) || 0;
          acc.platformCommissionPaise += Number(order.commissionPaise) || 0;
          acc.organizerPayablePaise += Number(order.organizerPayablePaise) || 0;
          return acc;
        },
        {
          grossVolumePaise: 0,
          platformCommissionPaise: 0,
          organizerPayablePaise: 0,
        },
      );

      return res.json({ totals, commissions, accounts, recentOrders: orders });
    } catch (error) {
      return next(error);
    }
  },
);

router.put(
  "/admin/commission",
  requireAuth,
  allowRoles("SUPER_ADMIN"),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = commissionRuleSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const filter = {
        scope: parsed.data.scope,
        organizationId: parsed.data.organizationId || null,
        eventId: parsed.data.eventId || null,
      };
      const rule = await PlatformCommission.findOneAndUpdate(
        filter,
        {
          $set: {
            ...parsed.data,
            organizationId: parsed.data.organizationId || null,
            eventId: parsed.data.eventId || null,
            isActive: true,
            updatedBy: req.user!.id,
          },
        },
        { upsert: true, new: true },
      ).lean();

      await FinancialAuditLog.create({
        organizationId: parsed.data.organizationId || null,
        actorId: req.user!.id,
        action: "COMMISSION_RULE_UPDATED",
        resourceType: "PlatformCommission",
        resourceId: String(rule._id),
        metadata: parsed.data,
      });

      return res.json({ rule });
    } catch (error) {
      return next(error);
    }
  },
);

export default router;
