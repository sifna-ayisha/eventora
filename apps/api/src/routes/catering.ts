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
  CateringOrder,
  DIETARY_TYPES,
  EventMenu,
  MENU_CATEGORIES,
  MealSchedule,
} from "../models/catering.js";

const router = Router();
const editableRoles = ["ORGANIZATION_ADMIN", "EVENT_MANAGER"] as const;

const menuItemSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().max(1000).optional().default(""),
  category: z.enum(MENU_CATEGORIES),
  dietaryType: z.enum(DIETARY_TYPES).optional().default("VEG"),
  quantity: z.coerce.number().int().min(0).max(1_000_000),
  costPerPlatePaise: z.coerce.number().int().min(0).max(100_000_000),
  supplierName: z.string().trim().max(160).optional().default(""),
  servingTime: z.string().trim().max(80).optional().default(""),
  dietaryNotes: z.string().max(500).optional().default(""),
});

const menuItemPatchSchema = menuItemSchema.partial();

const cateringOrderSchema = z.object({
  catererName: z.string().trim().min(1).max(160),
  contactPerson: z.string().trim().max(120).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  email: z.string().trim().email().or(z.literal("")).optional().default(""),
  guestCount: z.coerce.number().int().min(0).max(1_000_000),
  confirmedPlates: z.coerce.number().int().min(0).max(1_000_000),
  additionalPlates: z.coerce.number().int().min(0).max(1_000_000).optional().default(0),
  wastageQuantity: z.coerce.number().int().min(0).max(1_000_000).optional().default(0),
  costPerPlatePaise: z.coerce.number().int().min(0).max(100_000_000),
  estimatedBudgetPaise: z.coerce.number().int().min(0).max(10_000_000_000).optional().default(0),
  advancePaidPaise: z.coerce.number().int().min(0).max(10_000_000_000).optional().default(0),
  notes: z.string().max(1000).optional().default(""),
});

const cateringOrderPatchSchema = cateringOrderSchema.partial();

function computePaymentStatus(totalCostPaise: number, advancePaidPaise: number) {
  if (totalCostPaise === 0) return advancePaidPaise > 0 ? "PAID" : "UNPAID";
  if (advancePaidPaise <= 0) return "UNPAID";
  if (advancePaidPaise >= totalCostPaise) return "PAID";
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

// --- Menu Items ---
router.get(
  "/:eventId/menu",
  allowRoles("ORGANIZATION_ADMIN", "EVENT_MANAGER", "VOLUNTEER"),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });

      const items = await EventMenu.find({
        organizationId: req.user!.organizationId,
        eventId: event._id,
        isActive: true,
      })
        .sort({ category: 1, createdAt: 1 })
        .lean();

      const totalMenuCostPaise = items.reduce(
        (sum, item) => sum + (Number(item.totalCostPaise) || 0),
        0,
      );
      return res.json({ items, totalMenuCostPaise });
    } catch (error) {
      return next(error);
    }
  },
);

router.post(
  "/:eventId/menu",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = menuItemSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });

      const totalCostPaise =
        parsed.data.quantity * parsed.data.costPerPlatePaise;
      const item = await EventMenu.create({
        ...parsed.data,
        organizationId: req.user!.organizationId,
        eventId: event._id,
        totalCostPaise,
        createdBy: req.user!.id,
        updatedBy: req.user!.id,
      });
      return res.status(201).json({ item });
    } catch (error) {
      return next(error);
    }
  },
);

router.patch(
  "/:eventId/menu/:itemId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = menuItemPatchSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });
      if (!Types.ObjectId.isValid(String(req.params.itemId)))
        return res.status(404).json({ error: "Menu item not found" });

      const existing = await EventMenu.findOne({
        _id: req.params.itemId,
        organizationId: req.user!.organizationId,
        eventId: event._id,
        isActive: true,
      });
      if (!existing) return res.status(404).json({ error: "Menu item not found" });

      Object.assign(existing, parsed.data);
      existing.totalCostPaise = existing.quantity * existing.costPerPlatePaise;
      existing.updatedBy = new Types.ObjectId(req.user!.id);
      await existing.save();

      return res.json({ item: existing });
    } catch (error) {
      return next(error);
    }
  },
);

router.delete(
  "/:eventId/menu/:itemId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });
      if (!Types.ObjectId.isValid(String(req.params.itemId)))
        return res.status(404).json({ error: "Menu item not found" });

      const updated = await EventMenu.findOneAndUpdate(
        {
          _id: req.params.itemId,
          organizationId: req.user!.organizationId,
          eventId: event._id,
          isActive: true,
        },
        { $set: { isActive: false, updatedBy: req.user!.id } },
        { new: true },
      ).lean();
      if (!updated) return res.status(404).json({ error: "Menu item not found" });

      return res.json({ ok: true });
    } catch (error) {
      return next(error);
    }
  },
);

// --- Catering Orders ---
router.get(
  "/:eventId/catering",
  allowRoles("ORGANIZATION_ADMIN", "EVENT_MANAGER", "VOLUNTEER"),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });

      const orders = await CateringOrder.find({
        organizationId: req.user!.organizationId,
        eventId: event._id,
        isActive: true,
      })
        .sort({ createdAt: -1 })
        .lean();

      const totalEstimatedBudgetPaise = orders.reduce(
        (sum, order) => sum + (Number(order.estimatedBudgetPaise) || 0),
        0,
      );
      const totalActualCostPaise = orders.reduce(
        (sum, order) => sum + (Number(order.totalCostPaise) || 0),
        0,
      );
      const totalAdvancePaidPaise = orders.reduce(
        (sum, order) => sum + (Number(order.advancePaidPaise) || 0),
        0,
      );
      const totalGuests = orders.reduce(
        (sum, order) => sum + (Number(order.guestCount) || 0),
        0,
      );
      const totalPlates = orders.reduce(
        (sum, order) => sum + (Number(order.totalPlates) || 0),
        0,
      );
      const summary = {
        totalEstimatedBudgetPaise,
        totalActualCostPaise,
        totalAdvancePaidPaise,
        totalRemainingPaise: Math.max(0, totalActualCostPaise - totalAdvancePaidPaise),
        remainingBudgetPaise: totalEstimatedBudgetPaise - totalActualCostPaise,
        costPerGuestPaise:
          totalGuests > 0 ? Math.round(totalActualCostPaise / totalGuests) : 0,
        totalGuests,
        totalPlates,
      };

      return res.json({ orders, summary });
    } catch (error) {
      return next(error);
    }
  },
);

router.post(
  "/:eventId/catering",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = cateringOrderSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });

      const totalPlates =
        parsed.data.confirmedPlates + parsed.data.additionalPlates;
      const totalCostPaise = totalPlates * parsed.data.costPerPlatePaise;
      const remainingPaise = Math.max(
        0,
        totalCostPaise - parsed.data.advancePaidPaise,
      );
      const paymentStatus = computePaymentStatus(
        totalCostPaise,
        parsed.data.advancePaidPaise,
      );

      const order = await CateringOrder.create({
        ...parsed.data,
        organizationId: req.user!.organizationId,
        eventId: event._id,
        totalPlates,
        totalCostPaise,
        remainingPaise,
        paymentStatus,
        createdBy: req.user!.id,
        updatedBy: req.user!.id,
      });
      return res.status(201).json({ order });
    } catch (error) {
      return next(error);
    }
  },
);

router.patch(
  "/:eventId/catering/:orderId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = cateringOrderPatchSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });
      if (!Types.ObjectId.isValid(String(req.params.orderId)))
        return res.status(404).json({ error: "Catering order not found" });

      const existing = await CateringOrder.findOne({
        _id: req.params.orderId,
        organizationId: req.user!.organizationId,
        eventId: event._id,
        isActive: true,
      });
      if (!existing)
        return res.status(404).json({ error: "Catering order not found" });

      Object.assign(existing, parsed.data);
      existing.totalPlates = existing.confirmedPlates + existing.additionalPlates;
      existing.totalCostPaise = existing.totalPlates * existing.costPerPlatePaise;
      existing.remainingPaise = Math.max(
        0,
        existing.totalCostPaise - existing.advancePaidPaise,
      );
      existing.paymentStatus = computePaymentStatus(
        existing.totalCostPaise,
        existing.advancePaidPaise,
      );
      existing.updatedBy = new Types.ObjectId(req.user!.id);
      await existing.save();

      return res.json({ order: existing });
    } catch (error) {
      return next(error);
    }
  },
);

router.delete(
  "/:eventId/catering/:orderId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });
      if (!Types.ObjectId.isValid(String(req.params.orderId)))
        return res.status(404).json({ error: "Catering order not found" });

      const updated = await CateringOrder.findOneAndUpdate(
        {
          _id: req.params.orderId,
          organizationId: req.user!.organizationId,
          eventId: event._id,
          isActive: true,
        },
        { $set: { isActive: false, updatedBy: req.user!.id } },
        { new: true },
      ).lean();
      if (!updated)
        return res.status(404).json({ error: "Catering order not found" });

      return res.json({ ok: true });
    } catch (error) {
      return next(error);
    }
  },
);

const mealScheduleSchema = z.object({
  name: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80).optional().default("LUNCH"),
  date: z.string().min(1),
  startTime: z.string().trim().max(20).optional().default(""),
  endTime: z.string().trim().max(20).optional().default(""),
  servingLocation: z.string().trim().max(160).optional().default(""),
  catererOrderId: z.string().refine((v) => Types.ObjectId.isValid(v)).optional().nullable(),
  expectedPlates: z.coerce.number().int().min(0).max(1_000_000).optional().default(0),
  actualPlatesServed: z.coerce.number().int().min(0).max(1_000_000).optional().default(0),
  serviceType: z.enum(["BUFFET", "PLATED", "PACKED", "FOOD_COUNTER", "OTHER"]).optional().default("BUFFET"),
  status: z.enum(["PLANNED", "CONFIRMED", "SERVING", "COMPLETED", "CANCELLED"]).optional().default("PLANNED"),
  notes: z.string().max(1000).optional().default(""),
});

const mealSchedulePatchSchema = mealScheduleSchema.partial();

router.get(
  "/:eventId/meals",
  allowRoles("ORGANIZATION_ADMIN", "EVENT_MANAGER", "VOLUNTEER"),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });

      const meals = await MealSchedule.find({
        organizationId: req.user!.organizationId,
        eventId: event._id,
        isActive: true,
      })
        .sort({ date: 1, startTime: 1 })
        .lean();

      return res.json({ meals });
    } catch (error) {
      return next(error);
    }
  },
);

router.post(
  "/:eventId/meals",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = mealScheduleSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });

      const meal = await MealSchedule.create({
        ...parsed.data,
        date: new Date(parsed.data.date),
        catererOrderId: parsed.data.catererOrderId || null,
        organizationId: req.user!.organizationId,
        eventId: event._id,
        createdBy: req.user!.id,
        updatedBy: req.user!.id,
      });
      return res.status(201).json({ meal });
    } catch (error) {
      return next(error);
    }
  },
);

router.patch(
  "/:eventId/meals/:mealId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = mealSchedulePatchSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });
      if (!Types.ObjectId.isValid(String(req.params.mealId)))
        return res.status(404).json({ error: "Meal schedule not found" });

      const existing = await MealSchedule.findOne({
        _id: req.params.mealId,
        organizationId: req.user!.organizationId,
        eventId: event._id,
        isActive: true,
      });
      if (!existing) return res.status(404).json({ error: "Meal schedule not found" });

      Object.assign(existing, parsed.data);
      if (parsed.data.date) existing.date = new Date(parsed.data.date);
      existing.updatedBy = new Types.ObjectId(req.user!.id);
      await existing.save();

      return res.json({ meal: existing });
    } catch (error) {
      return next(error);
    }
  },
);

router.delete(
  "/:eventId/meals/:mealId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });
      if (!Types.ObjectId.isValid(String(req.params.mealId)))
        return res.status(404).json({ error: "Meal schedule not found" });

      const updated = await MealSchedule.findOneAndUpdate(
        {
          _id: req.params.mealId,
          organizationId: req.user!.organizationId,
          eventId: event._id,
          isActive: true,
        },
        { $set: { isActive: false, updatedBy: req.user!.id } },
        { new: true },
      ).lean();
      if (!updated) return res.status(404).json({ error: "Meal schedule not found" });

      return res.json({ ok: true });
    } catch (error) {
      return next(error);
    }
  },
);

export default router;
