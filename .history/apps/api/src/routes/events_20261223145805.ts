import { Router } from "express";
import mongoose, { Types } from "mongoose";
import { CreateEventSchema, EventRegistrationSchema } from "@makemypass/shared";
import { z } from "zod";
import { Event } from "../models/Event.js";
import { Organization } from "../models/Organization.js";
import { User } from "../models/User.js";
import { CheckIn, EventRegistration, Ticket } from "../models/domain.js";
import {
  allowRoles,
  requireAuth,
  requireOrganization,
  type AuthenticatedRequest,
} from "../middleware/auth.js";
import {
  RegistrationError,
  registerCustomer,
} from "../services/registration.js";
import { makeQrPng, hashVerificationToken } from "../services/tickets.js";
import { dispatchRegistrationNotification } from "../queues/notifications.js";

const router = Router();
const editableRoles = ["ORGANIZATION_ADMIN", "EVENT_MANAGER"] as const;
const idSchema = z.string().refine(Types.ObjectId.isValid, "Invalid event ID");
const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);

router.get("/public/:slug", async (req, res, next) => {
  try {
    const event = await Event.findOne({
      slug: req.params.slug,
      status: "PUBLISHED",
      visibility: "PUBLIC",
    })
      .select(
        "name slug description category bannerUrl startsAt endsAt timeZone venue locationUrl capacity registrationCount ticketCategories registrationFields registrationsEnabled registrationOpensAt registrationClosesAt",
      )
      .lean();
    if (!event) return res.status(404).json({ error: "Event not found" });
    const organization = await Organization.findById(event.organizationId)
      .select("name logoUrl")
      .lean();
    const now = new Date();
    const registrationOpen =
      event.registrationsEnabled &&
      (!event.registrationOpensAt || event.registrationOpensAt <= now) &&
      (!event.registrationClosesAt || event.registrationClosesAt > now) &&
      event.startsAt > now &&
      (event.capacity === undefined ||
        event.registrationCount < event.capacity);
    return res.json({
      event: {
        ...event,
        organization: organization
          ? { name: organization.name, logoUrl: organization.logoUrl }
          : null,
        remainingCapacity:
          event.capacity === undefined
            ? null
            : Math.max(0, event.capacity - event.registrationCount),
        registrationOpen,
        ticketCategories: event.ticketCategories.map(
          (category: {
            _id: Types.ObjectId;
            name: string;
            price: number;
            capacity?: number;
            sold: number;
          }) => ({
            ...category,
            remainingCapacity:
              category.capacity === undefined
                ? null
                : Math.max(0, category.capacity - category.sold),
            available:
              category.capacity === undefined ||
              category.sold < category.capacity,
          }),
        ),
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post(
  "/public/:slug/register",
  requireAuth,
  allowRoles("CUSTOMER"),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = EventRegistrationSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const slug = req.params.slug;
      if (typeof slug !== "string")
        return res.status(404).json({ error: "Event not found" });
      const registration = await registerCustomer(
        slug,
        req.user!.id,
        parsed.data,
      );
      let emailStatus: "QUEUED" | "SENT" | "FAILED" = "QUEUED";
      try {
        emailStatus = await dispatchRegistrationNotification(
          registration.notificationId,
        );
      } catch (error) {
        emailStatus = "FAILED";
        console.error(
          "Registration saved; confirmation email delivery failed",
          error,
        );
      }
      const qr = await makeQrPng(registration.ticket.verificationToken);
      return res.status(201).json({
        registration: registration.registration,
        ticket: {
          id: registration.ticket.id,
          categoryName: registration.ticket.categoryName,
          qrCodeDataUrl: `data:image/png;base64,${qr.toString("base64")}`,
        },
        event: registration.event,
        organizationName: registration.organizationName,
        emailStatus,
      });
    } catch (error) {
      if (error instanceof RegistrationError)
        return res.status(error.status).json({ error: error.message });
      return next(error);
    }
  },
);

router.use(requireAuth, requireOrganization);

router.get("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const scope =
      req.user!.role === "EVENT_MANAGER"
        ? { _id: { $in: req.user!.assignedEventIds } }
        : {};
    const events = await Event.find({
      organizationId: req.user!.organizationId,
      ...scope,
    })
      .sort({ startsAt: 1 })
      .limit(100)
      .lean();
    return res.json({ events });
  } catch (error) {
    return next(error);
  }
});

router.post(
  "/",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = CreateEventSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const input = parsed.data;
      const baseSlug = input.slug || slugify(input.name);
      const event = await Event.create({
        ...input,
        slug: baseSlug,
        organizationId: req.user!.organizationId,
        createdBy: req.user!.id,
      });
      return res.status(201).json({ event });
    } catch (error) {
      return next(error);
    }
  },
);

router.get("/:id", async (req: AuthenticatedRequest, res, next) => {
  const parsedId = idSchema.safeParse(req.params.id);
  if (!parsedId.success)
    return res.status(404).json({ error: "Event not found" });
  try {
    const filter = {
      _id: parsedId.data,
      organizationId: req.user!.organizationId,
      ...(req.user!.role === "EVENT_MANAGER"
        ? { _id: { $in: req.user!.assignedEventIds, $eq: parsedId.data } }
        : {}),
    };
    const event = await Event.findOne(filter).lean();
    if (!event) return res.status(404).json({ error: "Event not found" });
    return res.json({ event });
  } catch (error) {
    return next(error);
  }
});

router.put(
  "/:id",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsedId = idSchema.safeParse(req.params.id);
    const parsed = CreateEventSchema.safeParse(req.body);
    if (!parsedId.success)
      return res.status(404).json({ error: "Event not found" });
    if (!parsed.success) return next(parsed.error);
    try {
      const assignment =
        req.user!.role === "EVENT_MANAGER"
          ? { _id: { $in: req.user!.assignedEventIds, $eq: parsedId.data } }
          : {};
      const filter = {
        _id: parsedId.data,
        organizationId: req.user!.organizationId,
        ...assignment,
      };
      const current = await Event.findOne(filter);
      if (!current) return res.status(404).json({ error: "Event not found" });
      if (
        parsed.data.capacity !== undefined &&
        parsed.data.capacity < current.registrationCount
      )
        return res.status(409).json({
          error: "Capacity cannot be lower than existing registrations",
        });
      const existingCategories = new Map<
        string,
        { _id: Types.ObjectId; name: string; sold: number }
      >(
        current.ticketCategories.map(
          (category: { _id: Types.ObjectId; name: string; sold: number }) => [
            category.name,
            category,
          ],
        ),
      );
      const incomingNames = new Set(
        parsed.data.ticketCategories.map((category) => category.name),
      );
      if (
        current.ticketCategories.some(
          (category: { sold: number; name: string }) =>
            category.sold > 0 && !incomingNames.has(category.name),
        )
      )
        return res.status(409).json({
          error: "Ticket categories with registrations cannot be removed",
        });
      const loweredCategory = parsed.data.ticketCategories.find((category) => {
        const existing = existingCategories.get(category.name);
        return (
          existing &&
          category.capacity !== undefined &&
          category.capacity < existing.sold
        );
      });
      if (loweredCategory)
        return res.status(409).json({
          error: `Capacity for ${loweredCategory.name} cannot be lower than tickets already sold`,
        });
      const ticketCategories = parsed.data.ticketCategories.map((category) => {
        const existing = existingCategories.get(category.name);
        return {
          ...category,
          ...(existing
            ? { _id: existing._id, sold: existing.sold }
            : { sold: 0 }),
        };
      });
      const event = await Event.findOneAndUpdate(
        filter,
        { ...parsed.data, ticketCategories },
        { new: true, runValidators: true },
      ).lean();
      if (!event) return res.status(404).json({ error: "Event not found" });
      return res.json({ event });
    } catch (error) {
      return next(error);
    }
  },
);

router.delete(
  "/:id",
  allowRoles("ORGANIZATION_ADMIN"),
  async (req: AuthenticatedRequest, res, next) => {
    const parsedId = idSchema.safeParse(req.params.id);
    if (!parsedId.success)
      return res.status(404).json({ error: "Event not found" });
    try {
      const result = await Event.deleteOne({
        _id: parsedId.data,
        organizationId: req.user!.organizationId,
      });
      if (!result.deletedCount)
        return res.status(404).json({ error: "Event not found" });
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  },
);

router.get(
  "/:id/attendance",
  allowRoles("ORGANIZATION_ADMIN", "EVENT_MANAGER", "VOLUNTEER"),
  async (req: AuthenticatedRequest, res, next) => {
    const parsedId = idSchema.safeParse(req.params.id);
    if (!parsedId.success)
      return res.status(404).json({ error: "Event not found" });
    if (
      req.user!.role !== "ORGANIZATION_ADMIN" &&
      !req.user!.assignedEventIds.includes(parsedId.data)
    )
      return res.status(403).json({ error: "Event assignment required" });
    try {
      const event = await Event.findOne({
        _id: parsedId.data,
        organizationId: req.user!.organizationId,
      })
        .select("_id")
        .lean();
      if (!event) return res.status(404).json({ error: "Event not found" });
      const [total, checkedIn] = await Promise.all([
        EventRegistration.countDocuments({
          organizationId: req.user!.organizationId,
          eventId: event._id,
          status: "CONFIRMED",
        }),
        CheckIn.countDocuments({
          organizationId: req.user!.organizationId,
          eventId: event._id,
        }),
      ]);
      return res.json({
        total,
        checkedIn,
        remaining: Math.max(0, total - checkedIn),
      });
    } catch (error) {
      return next(error);
    }
  },
);

router.post(
  "/check-in/verify",
  requireAuth,
  requireOrganization,
  allowRoles("ORGANIZATION_ADMIN", "EVENT_MANAGER", "VOLUNTEER"),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = z
      .object({ token: z.string().min(32).max(256) })
      .safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const ticket = await Ticket.findOne({
        verificationTokenHash: hashVerificationToken(parsed.data.token),
      })
        .select("+verificationTokenHash")
        .lean();
      if (!ticket || String(ticket.organizationId) !== req.user!.organizationId)
        return res
          .status(404)
          .json({ status: "INVALID", error: "Ticket is invalid" });
      if (
        req.user!.role !== "ORGANIZATION_ADMIN" &&
        !req.user!.assignedEventIds.includes(String(ticket.eventId))
      )
        return res.status(403).json({ error: "Event assignment required" });
      if (ticket.status !== "VALID")
        return res.status(409).json({
          status: "ALREADY_CHECKED_IN",
          error: "Ticket has already been checked in",
        });
      const session = await mongoose.startSession();
      try {
        let attendee:
          | {
              name: string;
              registrationCode: string;
              eventName: string;
              ticketCategory: string;
              checkedInAt: Date;
            }
          | undefined;
        await session.withTransaction(async () => {
          const claimed = await Ticket.updateOne(
            {
              _id: ticket._id,
              organizationId: req.user!.organizationId,
              status: "VALID",
            },
            { $set: { status: "USED" } },
            { session },
          );
          if (!claimed.modifiedCount) return;
          const [checkIn] = await CheckIn.create(
            [
              {
                organizationId: ticket.organizationId,
                eventId: ticket.eventId,
                registrationId: ticket.registrationId,
                ticketId: ticket._id,
                scannedBy: req.user!.id,
              },
            ],
            { session },
          );
          await EventRegistration.updateOne(
            {
              _id: ticket.registrationId,
              organizationId: ticket.organizationId,
              status: "CONFIRMED",
            },
            { $set: { checkedInAt: checkIn.checkedInAt } },
            { session },
          );
          const registration = await EventRegistration.findOne({
            _id: ticket.registrationId,
            organizationId: ticket.organizationId,
          })
            .session(session)
            .select("registrationCode customerId");
          const event = await Event.findOne({
            _id: ticket.eventId,
            organizationId: ticket.organizationId,
          })
            .session(session)
            .select("name");
          const customer = registration
            ? await User.findById(registration.customerId)
                .session(session)
                .select("name")
            : null;
          if (registration && event && customer)
            attendee = {
              name: customer.name,
              registrationCode: registration.registrationCode,
              eventName: event.name,
              ticketCategory: ticket.categoryName,
              checkedInAt: checkIn.checkedInAt,
            };
        });
        if (!attendee)
          return res.status(409).json({
            status: "ALREADY_CHECKED_IN",
            error: "Ticket has already been checked in",
          });
        return res.json({ status: "VALID", attendee });
      } finally {
        await session.endSession();
      }
    } catch (error) {
      if ((error as { code?: number }).code === 11000)
        return res.status(409).json({
          status: "ALREADY_CHECKED_IN",
          error: "Ticket has already been checked in",
        });
      return next(error);
    }
  },
);

export default router;
