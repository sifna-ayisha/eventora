import { Router } from "express";
import {
  allowRoles,
  requireAuth,
  type AuthenticatedRequest,
} from "../middleware/auth.js";
import { Organization } from "../models/Organization.js";
import { User } from "../models/User.js";
import { Event } from "../models/Event.js";
import { CheckIn, EventRegistration, Ticket } from "../models/domain.js";

const router = Router();
router.use(requireAuth, allowRoles("SUPER_ADMIN"));

router.get("/overview", async (_req: AuthenticatedRequest, res, next) => {
  try {
    const [organizations, users, events, registrations, tickets, checkedIn] =
      await Promise.all([
        Organization.countDocuments({}),
        User.countDocuments({ isActive: true }),
        Event.countDocuments({}),
        EventRegistration.countDocuments({ status: "CONFIRMED" }),
        Ticket.countDocuments({ status: { $in: ["VALID", "USED"] } }),
        CheckIn.countDocuments({}),
      ]);
    const recentOrganizations = await Organization.find({})
      .sort({ createdAt: -1 })
      .limit(8)
      .select("name slug plan status createdAt logoUrl")
      .lean();
    return res.json({
      metrics: {
        organizations,
        users,
        events,
        registrations,
        tickets,
        checkedIn,
        revenueMinor: 0,
      },
      organizations: recentOrganizations,
      configuration: {
        payments: Boolean(process.env.PAYMENT_PROVIDER_KEY),
        email: Boolean(process.env.EMAIL_FROM && process.env.RESEND_API_KEY),
        whatsapp: Boolean(
          process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID,
        ),
        localUploads: true,
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/organizations", async (req: AuthenticatedRequest, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";
    const filter = search
      ? {
          $or: [
            { name: { $regex: search, $options: "i" } },
            { slug: { $regex: search, $options: "i" } },
          ],
        }
      : {};
    const [organizations, total] = await Promise.all([
      Organization.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Organization.countDocuments(filter),
    ]);
    return res.json({
      organizations,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
