import { Router } from "express";
import { Types } from "mongoose";
import { CreateEventSchema, EventRegistrationSchema } from "@makemypass/shared";
import { z } from "zod";
import { Event } from "../models/Event.js";
import { Organization } from "../models/Organization.js";
import { User } from "../models/User.js";
import { AuditLog, CheckIn, EventRegistration, Program, Speaker, Ticket } from "../models/domain.js";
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
import { dispatchRegistrationNotification } from "../queues/notifications.js";
import { createTicketPdf, hashVerificationToken, makeQrPng } from "../services/tickets.js";
import { loadTicketDetails } from "../services/ticketDetails.js";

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

const registrationListSchema = z.object({
  search: z.string().trim().max(120).default(""),
  status: z.enum(["CONFIRMED", "CANCELLED", "WAITLISTED", "REFUNDED"]).optional(),
  ticketStatus: z.enum(["VALID", "USED", "REVOKED"]).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(25),
});

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function csvCell(value: unknown) {
  let text = value == null ? "" : String(value);
  if (/^[\s]*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

async function registrationFilterFor(
  eventId: Types.ObjectId,
  req: AuthenticatedRequest,
  query: z.infer<typeof registrationListSchema>,
) {
  const event = await Event.findOne({
    _id: eventId,
    organizationId: req.user!.organizationId,
    ...(req.user!.role === "EVENT_MANAGER"
      ? { _id: { $in: req.user!.assignedEventIds, $eq: eventId } }
      : {}),
  }).select("_id").lean();
  if (!event) return null;
  const filter: Record<string, unknown> = {
    organizationId: req.user!.organizationId,
    eventId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.from || query.to
      ? { createdAt: { ...(query.from ? { $gte: query.from } : {}), ...(query.to ? { $lte: query.to } : {}) } }
      : {}),
  };
  if (query.search) {
    const expression = new RegExp(escapeRegex(query.search), "i");
    const customerIds = await User.find({
      $or: [{ name: expression }, { email: expression }],
    }).distinct("_id");
    filter.$or = [
      { registrationCode: expression },
      ...(customerIds.length ? [{ customerId: { $in: customerIds } }] : []),
    ];
  }
  if (query.ticketStatus) {
    const ticketRegistrationIds = await Ticket.find({
      organizationId: req.user!.organizationId,
      eventId,
      status: query.ticketStatus,
    }).distinct("registrationId");
    filter._id = { $in: ticketRegistrationIds };
  }
  return { event, filter };
}

router.get("/public", async (req, res, next) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const category =
      typeof req.query.category === "string" ? req.query.category.trim() : "";
    const location =
      typeof req.query.location === "string" ? req.query.location.trim() : "";
    const price =
      typeof req.query.price === "string" ? req.query.price.trim() : "";
    const dateFilter =
      typeof req.query.date === "string" ? req.query.date.trim() : "";
    const sort =
      typeof req.query.sort === "string" ? req.query.sort.trim() : "upcoming";
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 12));

    const filter: Record<string, unknown> = {
      status: "PUBLISHED",
      visibility: "PUBLIC",
    };

    if (q) {
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [
        { name: rx },
        { shortDescription: rx },
        { category: rx },
        { city: rx },
        { venue: rx },
      ];
    }
    if (category && category !== "ALL") {
      filter.category = new RegExp(
        `^${category.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        "i",
      );
    }
    if (location && location !== "ALL") {
      const locRx = new RegExp(
        location.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i",
      );
      filter.$and = [
        ...(Array.isArray(filter.$and) ? filter.$and : []),
        { $or: [{ city: locRx }, { venue: locRx }] },
      ];
    }
    if (price === "free") {
      filter.$and = [
        ...(Array.isArray(filter.$and) ? filter.$and : []),
        {
          $or: [
            { ticketCategories: { $size: 0 } },
            { "ticketCategories.price": 0 },
          ],
        },
      ];
    } else if (price === "paid") {
      filter["ticketCategories.price"] = { $gt: 0 };
    }

    const now = new Date();
    if (dateFilter === "today") {
      const endOfDay = new Date(now);
      endOfDay.setHours(23, 59, 59, 999);
      filter.startsAt = { $gte: now, $lte: endOfDay };
    } else if (dateFilter === "week") {
      const endOfWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      filter.startsAt = { $gte: now, $lte: endOfWeek };
    } else if (dateFilter === "month") {
      const endOfMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      filter.startsAt = { $gte: now, $lte: endOfMonth };
    } else if (sort === "upcoming") {
      filter.endsAt = { $gte: now };
    }

    const sortSpec: Record<string, 1 | -1> =
      sort === "popular"
        ? { registrationCount: -1, startsAt: 1 }
        : sort === "latest"
          ? { createdAt: -1 }
          : { startsAt: 1 };

    const [events, total, categories, cities] = await Promise.all([
      Event.find(filter)
        .select(
          "name slug shortDescription category eventType bannerUrl thumbnailUrl startsAt endsAt timeZone venue city capacity registrationCount ticketCategories",
        )
        .populate("organizationId", "name slug logoUrl")
        .sort(sortSpec)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Event.countDocuments(filter),
      Event.distinct("category", { status: "PUBLISHED", visibility: "PUBLIC" }),
      Event.distinct("city", {
        status: "PUBLISHED",
        visibility: "PUBLIC",
        city: { $nin: [null, ""] },
      }),
    ]);

    return res.json({
      events: events.map((event) => ({
        ...event,
        organization: event.organizationId,
      })),
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      facets: {
        categories: categories.filter(Boolean).sort(),
        cities: cities.filter(Boolean).sort(),
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/public/:slug", async (req, res, next) => {
  try {
    const event = await Event.findOne({
      slug: req.params.slug,
      status: "PUBLISHED",
      visibility: "PUBLIC",
    })
      .select(
        "organizationId name slug description shortDescription category eventType bannerUrl thumbnailUrl startsAt endsAt timeZone venue address city locationUrl meetingUrl capacity registrationCount ticketCategories registrationFields registrationsEnabled registrationOpensAt registrationClosesAt approvalRequired terms cancellationPolicy maxTicketsPerUser",
      )
      .lean();
    if (!event) return res.status(404).json({ error: "Event not found" });
    const [organization, speakers, program] = await Promise.all([
      Organization.findById(event.organizationId).select("name logoUrl").lean(),
      Speaker.find({ organizationId: event.organizationId, eventId: event._id, isPublished: { $ne: false } }).select("name role designation organization topics biography photoUrl socialLinks sessionTitle").sort({ name: 1 }).lean(),
      Program.find({ organizationId: event.organizationId, eventId: event._id, isPublic: { $ne: false }, status: { $ne: "CANCELLED" } }).select("title category topic description startsAt endsAt venue stage status capacity speakerIds order").sort({ startsAt: 1, order: 1 }).populate("speakerIds", "name designation photoUrl").lean(),
    ]);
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
        speakers,
        program,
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
      let emailStatus: "QUEUED" | "SENT" | "FAILED" | "DISABLED" = "QUEUED";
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
          ticketNumber: registration.ticket.ticketNumber,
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
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const status = typeof req.query.status === "string" ? req.query.status : "";
    const category = typeof req.query.category === "string" ? req.query.category : "";
    const sortKey = typeof req.query.sort === "string" ? req.query.sort : "startsAt";
    const sortField = ({ startsAt: "startsAt", createdAt: "createdAt", name: "name" } as const)[sortKey as "startsAt" | "createdAt" | "name"] || "startsAt";
    const scope =
      req.user!.role === "EVENT_MANAGER"
        ? { _id: { $in: req.user!.assignedEventIds } }
        : {};
    const filter = {
      organizationId: req.user!.organizationId,
      ...scope,
      ...(status ? { status } : {}),
      ...(category ? { category } : {}),
      ...(search ? { $or: [{ name: { $regex: search, $options: "i" } }, { slug: { $regex: search, $options: "i" } }, { venue: { $regex: search, $options: "i" } }] } : {}),
    };
    const [events, total] = await Promise.all([
      Event.find(filter).sort({ [sortField]: sortField === "name" ? 1 : -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Event.countDocuments(filter),
    ]);
    return res.json({ events, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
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
      await AuditLog.create({ organizationId: req.user!.organizationId, actorId: req.user!.id, action: "event.created", resourceType: "Event", resourceId: event._id });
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

router.get(
  "/:id/registrations",
  allowRoles("ORGANIZATION_ADMIN", "EVENT_MANAGER"),
  async (req: AuthenticatedRequest, res, next) => {
    const parsedId = idSchema.safeParse(req.params.id);
    const parsedQuery = registrationListSchema.safeParse(req.query);
    if (!parsedId.success) return res.status(404).json({ error: "Event not found" });
    if (!parsedQuery.success) return next(parsedQuery.error);
    try {
      const scope = await registrationFilterFor(new Types.ObjectId(parsedId.data), req, parsedQuery.data);
      if (!scope) return res.status(404).json({ error: "Event not found" });
      const baseFilter = { organizationId: req.user!.organizationId, eventId: parsedId.data };
      const [rows, total, confirmed, cancelled, waitlisted, checkedIn, ticketsIssued, pendingCheckIns, activeTickets] = await Promise.all([
        EventRegistration.find(scope.filter)
          .sort({ createdAt: -1 })
          .skip((parsedQuery.data.page - 1) * parsedQuery.data.limit)
          .limit(parsedQuery.data.limit)
          .populate("customerId", "name email")
          .lean(),
        EventRegistration.countDocuments(scope.filter),
        EventRegistration.countDocuments({ ...baseFilter, status: "CONFIRMED" }),
        EventRegistration.countDocuments({ ...baseFilter, status: "CANCELLED" }),
        EventRegistration.countDocuments({ ...baseFilter, status: "WAITLISTED" }),
        EventRegistration.countDocuments({ ...baseFilter, status: "CONFIRMED", checkedInAt: { $ne: null } }),
        Ticket.countDocuments(baseFilter),
        Ticket.countDocuments({ ...baseFilter, status: "VALID" }),
        Ticket.countDocuments({ ...baseFilter, status: { $in: ["VALID", "USED"] } }),
      ]);
      const registrationIds = rows.map((row: { _id: Types.ObjectId }) => row._id);
      const tickets = await Ticket.find({ registrationId: { $in: registrationIds } })
        .select("registrationId ticketNumber categoryName status")
        .lean();
      const ticketByRegistration = new Map(tickets.map((ticket: { _id: Types.ObjectId; registrationId: Types.ObjectId; ticketNumber?: string; categoryName: string; status: string }) => [String(ticket.registrationId), { id: String(ticket._id), ticketNumber: ticket.ticketNumber ?? String(ticket._id).slice(-8).toUpperCase(), categoryName: ticket.categoryName, status: ticket.status }]));
      return res.json({
        registrations: rows.map((row: { _id: Types.ObjectId; customerId: { name: string; email: string } | null; registrationCode: string; status: string; createdAt: Date; checkedInAt: Date | null }) => ({
          id: String(row._id),
          name: row.customerId?.name ?? "Removed customer",
          email: row.customerId?.email ?? "",
          registrationCode: row.registrationCode,
          status: row.status,
          registeredAt: row.createdAt,
          checkedInAt: row.checkedInAt,
          ticket: ticketByRegistration.get(String(row._id)) ?? null,
        })),
        pagination: { page: parsedQuery.data.page, limit: parsedQuery.data.limit, total, pages: Math.ceil(total / parsedQuery.data.limit) },
        summary: {
          confirmed,
          cancelled,
          waitlisted,
          checkedIn,
          ticketsIssued,
          pendingCheckIns,
          checkInPercentage: activeTickets ? Math.round((checkedIn / activeTickets) * 1000) / 10 : 0,
        },
      });
    } catch (error) { return next(error); }
  },
);

router.get(
  "/:id/tickets/:ticketId/pdf",
  allowRoles("ORGANIZATION_ADMIN", "EVENT_MANAGER"),
  async (req: AuthenticatedRequest, res, next) => {
    const eventId = idSchema.safeParse(req.params.id);
    const ticketId = idSchema.safeParse(req.params.ticketId);
    if (!eventId.success || !ticketId.success)
      return res.status(404).json({ error: "Ticket not found" });
    try {
      const event = await Event.findOne({
        _id: eventId.data,
        organizationId: req.user!.organizationId,
        ...(req.user!.role === "EVENT_MANAGER"
          ? { _id: { $in: req.user!.assignedEventIds, $eq: eventId.data } }
          : {}),
      }).select("_id").lean();
      if (!event) return res.status(404).json({ error: "Ticket not found" });
      const ticket = await Ticket.findOne({
        _id: ticketId.data,
        organizationId: req.user!.organizationId,
        eventId: eventId.data,
      }).select("ticketNumber").lean();
      if (!ticket) return res.status(404).json({ error: "Ticket not found" });
      const details = await loadTicketDetails(ticketId.data);
      if (!details) return res.status(404).json({ error: "Ticket not found" });
      const pdf = await createTicketPdf(details);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="eventora-${details.ticketNumber}.pdf"`);
      res.setHeader("Content-Length", pdf.length);
      return res.send(pdf);
    } catch (error) {
      return next(error);
    }
  },
);

router.get(
  "/:id/registrations/export.csv",
  allowRoles("ORGANIZATION_ADMIN", "EVENT_MANAGER"),
  async (req: AuthenticatedRequest, res, next) => {
    const parsedId = idSchema.safeParse(req.params.id);
    const parsedQuery = registrationListSchema.safeParse({ ...req.query, page: 1, limit: 100 });
    if (!parsedId.success) return res.status(404).json({ error: "Event not found" });
    if (!parsedQuery.success) return next(parsedQuery.error);
    try {
      const scope = await registrationFilterFor(new Types.ObjectId(parsedId.data), req, parsedQuery.data);
      if (!scope) return res.status(404).json({ error: "Event not found" });
      const event = await Event.findById(parsedId.data).select("slug").lean();
      if (!event) return res.status(404).json({ error: "Event not found" });
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${event.slug}-registrations.csv"`);
      res.write("Registration code,Attendee name,Attendee email,Status,Registered at,Checked in at\r\n");
      const cursor = EventRegistration.find(scope.filter)
        .sort({ createdAt: -1 })
        .populate("customerId", "name email")
        .cursor();
      for await (const row of cursor) {
        const customer = row.customerId as unknown as { name?: string; email?: string } | null;
        const values = [row.registrationCode, customer?.name, customer?.email, row.status, row.createdAt?.toISOString(), row.checkedInAt?.toISOString()];
        res.write(`${values.map(csvCell).join(",")}\r\n`);
      }
      return res.end();
    } catch (error) {
      if (!res.headersSent) return next(error);
      return res.end();
    }
  },
);

router.patch(
  "/:id",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsedId = idSchema.safeParse(req.params.id);
    if (!parsedId.success) return res.status(404).json({ error: "Event not found" });
    try {
      const current = await Event.findOne({ _id: parsedId.data, organizationId: req.user!.organizationId });
      if (!current) return res.status(404).json({ error: "Event not found" });
      const merged = Object.fromEntries(
        Object.entries({ ...current.toObject(), ...req.body }).map(([k, v]) => [k, v === null ? undefined : v]),
      );
      const parsed = CreateEventSchema.safeParse(merged);
      if (!parsed.success) return next(parsed.error);
      if (parsed.data.capacity !== undefined && parsed.data.capacity < current.registrationCount)
        return res.status(409).json({ error: "Capacity cannot be lower than existing registrations" });
      const existing = new Map<string, { _id: Types.ObjectId; sold: number }>(current.ticketCategories.map((category: { _id: Types.ObjectId; name: string; sold: number }) => [category.name, { _id: category._id, sold: category.sold }]));
      const ticketCategories = parsed.data.ticketCategories.map((category) => ({ ...category, ...(existing.has(category.name) ? { _id: existing.get(category.name)!._id, sold: existing.get(category.name)!.sold } : { sold: 0 }) }));
      current.set({ ...parsed.data, ticketCategories });
      await current.save();
      await AuditLog.create({ organizationId: req.user!.organizationId, actorId: req.user!.id, action: "event.updated", resourceType: "Event", resourceId: current._id });
      return res.json({ event: current });
    } catch (error) { return next(error); }
  },
);

router.post("/:id/publish", allowRoles(...editableRoles), async (req: AuthenticatedRequest, res, next) => {
  const parsed = idSchema.safeParse(req.params.id);
  if (!parsed.success) return res.status(404).json({ error: "Event not found" });
  try {
    const event = await Event.findOne({ _id: parsed.data, organizationId: req.user!.organizationId });
    if (!event) return res.status(404).json({ error: "Event not found" });
    if (event.status === "ARCHIVED" || event.status === "CANCELLED") return res.status(409).json({ error: "Archived or cancelled events cannot be published" });
    if (event.endsAt <= new Date()) return res.status(409).json({ error: "An event in the past cannot be published" });
    event.status = "PUBLISHED";
    await event.save();
    await AuditLog.create({ organizationId: req.user!.organizationId, actorId: req.user!.id, action: "event.published", resourceType: "Event", resourceId: event._id });
    return res.json({ event });
  } catch (error) { return next(error); }
});

router.post("/:id/unpublish", allowRoles(...editableRoles), async (req: AuthenticatedRequest, res, next) => {
  const parsed = idSchema.safeParse(req.params.id);
  if (!parsed.success) return res.status(404).json({ error: "Event not found" });
  try {
    const event = await Event.findOneAndUpdate({ _id: parsed.data, organizationId: req.user!.organizationId, status: "PUBLISHED" }, { status: "DRAFT" }, { new: true });
    if (!event) return res.status(404).json({ error: "Published event not found" });
    await AuditLog.create({ organizationId: req.user!.organizationId, actorId: req.user!.id, action: "event.unpublished", resourceType: "Event", resourceId: event._id });
    return res.json({ event });
  } catch (error) { return next(error); }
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
      const result = await Event.updateOne({
        _id: parsedId.data,
        organizationId: req.user!.organizationId,
        status: { $ne: "ARCHIVED" },
      }, { $set: { status: "ARCHIVED", registrationsEnabled: false } });
      if (!result.modifiedCount)
        return res.status(404).json({ error: "Event not found" });
      await AuditLog.create({ organizationId: req.user!.organizationId, actorId: req.user!.id, action: "event.archived", resourceType: "Event", resourceId: parsedId.data });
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
      .object({
        token: z.string().min(32).max(256).optional(),
        ticketNumber: z.string().trim().min(8).max(40).optional(),
      })
      .refine((value) => Boolean(value.token) !== Boolean(value.ticketNumber), {
        message: "Provide a QR token or ticket number",
      })
      .safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const ticket = parsed.data.token
        ? await Ticket.findOne({
            verificationTokenHash: hashVerificationToken(parsed.data.token),
          }).select("+verificationTokenHash")
        : await Ticket.findOne({
            ticketNumber: parsed.data.ticketNumber!.toUpperCase(),
          });
      if (!ticket || String(ticket.organizationId) !== req.user!.organizationId)
        return res
          .status(404)
          .json({ status: "INVALID", error: "Ticket is invalid" });
      if (
        req.user!.role !== "ORGANIZATION_ADMIN" &&
        !req.user!.assignedEventIds.includes(String(ticket.eventId))
      )
        return res.status(403).json({ error: "Event assignment required" });
      if (ticket.status === "USED")
        return res.status(409).json({
          status: "ALREADY_CHECKED_IN",
          error: "Ticket has already been checked in",
        });
      if (ticket.status !== "VALID")
        return res.status(404).json({ status: "INVALID", error: "Ticket is invalid" });
      const [registration, event] = await Promise.all([
        EventRegistration.findOne({
          _id: ticket.registrationId,
          organizationId: ticket.organizationId,
          eventId: ticket.eventId,
          status: "CONFIRMED",
        }).select("registrationCode customerId"),
        Event.findOne({ _id: ticket.eventId, organizationId: ticket.organizationId }).select("name"),
      ]);
      if (!registration || !event)
        return res.status(404).json({ status: "INVALID", error: "Ticket is not associated with an active registration" });
      const customer = await User.findById(registration.customerId).select("name");
      if (!customer)
        return res.status(404).json({ status: "INVALID", error: "Attendee account was not found" });
      const claimTime = new Date();
      const claimed = await Ticket.findOneAndUpdate(
        {
          _id: ticket._id,
          organizationId: req.user!.organizationId,
          eventId: ticket.eventId,
          status: "VALID",
        },
        { $set: { status: "USED" } },
        { new: true },
      );
      if (!claimed)
        return res.status(409).json({
          status: "ALREADY_CHECKED_IN",
          error: "Ticket has already been checked in",
        });
      try {
        const checkIn = await CheckIn.create({
          organizationId: ticket.organizationId,
          eventId: ticket.eventId,
          registrationId: ticket.registrationId,
          ticketId: ticket._id,
          scannedBy: req.user!.id,
          checkedInAt: claimTime,
        });
        await EventRegistration.updateOne(
          {
            _id: ticket.registrationId,
            organizationId: ticket.organizationId,
            eventId: ticket.eventId,
            status: "CONFIRMED",
          },
          { $set: { checkedInAt: checkIn.checkedInAt } },
        );
        return res.json({
          status: "VALID",
          attendee: {
            name: customer.name,
            registrationCode: registration.registrationCode,
            eventName: event.name,
            ticketCategory: ticket.categoryName,
            checkedInAt: checkIn.checkedInAt,
          },
        });
      } catch (error) {
        const checkInExists = await CheckIn.exists({
          organizationId: ticket.organizationId,
          registrationId: ticket.registrationId,
        });
        if (!checkInExists) {
          await Ticket.updateOne(
            { _id: ticket._id, status: "USED" },
            { $set: { status: "VALID" } },
          );
        }
        throw error;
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

const speakerBodySchema = z.object({
  name: z.string().trim().min(1).max(120),
  role: z.enum(["SPEAKER", "PERFORMER", "ARTIST", "TRAINER", "PANELIST"]).optional(),
  designation: z.string().trim().max(120).optional(),
  organization: z.string().trim().max(120).optional(),
  biography: z.string().trim().max(4000).optional(),
  email: z.string().trim().email().max(254).or(z.literal("")).optional(),
  phone: z.string().trim().max(40).optional(),
  photoUrl: z.string().trim().max(500).optional(),
  socialLinks: z
    .object({
      linkedin: z.string().trim().max(500).optional(),
      twitter: z.string().trim().max(500).optional(),
      website: z.string().trim().max(500).optional(),
    })
    .optional(),
  isPublished: z.boolean().optional(),
  sessionTitle: z.string().trim().max(160).optional(),
  sessionDescription: z.string().trim().max(4000).optional(),
  venue: z.string().trim().max(160).optional(),
});

router.get("/:id/speakers", async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await Event.findOne({ _id: req.params.id, organizationId: req.user!.organizationId });
    if (!event) return res.status(404).json({ error: "Event not found" });
    const speakers = await Speaker.find({
      organizationId: req.user!.organizationId,
      eventId: event._id,
    })
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ speakers });
  } catch (error) {
    return next(error);
  }
});

router.post(
  "/:id/speakers",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = speakerBodySchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await Event.findOne({ _id: req.params.id, organizationId: req.user!.organizationId });
      if (!event) return res.status(404).json({ error: "Event not found" });
      const speaker = await Speaker.create({
        ...parsed.data,
        organizationId: req.user!.organizationId,
        eventId: event._id,
      });
      await AuditLog.create({
        organizationId: req.user!.organizationId,
        actorId: req.user!.id,
        action: "speaker.created",
        entityType: "Speaker",
        entityId: speaker._id,
        metadata: { eventId: event._id, name: speaker.name },
      });
      return res.status(201).json({ speaker });
    } catch (error) {
      return next(error);
    }
  },
);

router.patch(
  "/:id/speakers/:speakerId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = speakerBodySchema.partial().safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await Event.findOne({ _id: req.params.id, organizationId: req.user!.organizationId });
      if (!event) return res.status(404).json({ error: "Event not found" });
      const speaker = await Speaker.findOneAndUpdate(
        {
          _id: req.params.speakerId,
          organizationId: req.user!.organizationId,
          eventId: event._id,
        },
        { $set: parsed.data },
        { new: true, runValidators: true },
      );
      if (!speaker) return res.status(404).json({ error: "Speaker not found" });
      await AuditLog.create({
        organizationId: req.user!.organizationId,
        actorId: req.user!.id,
        action: "speaker.updated",
        entityType: "Speaker",
        entityId: speaker._id,
        metadata: { eventId: event._id, name: speaker.name },
      });
      return res.json({ speaker });
    } catch (error) {
      return next(error);
    }
  },
);

router.delete(
  "/:id/speakers/:speakerId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const event = await Event.findOne({ _id: req.params.id, organizationId: req.user!.organizationId });
      if (!event) return res.status(404).json({ error: "Event not found" });
      const deleted = await Speaker.findOneAndDelete({
        _id: req.params.speakerId,
        organizationId: req.user!.organizationId,
        eventId: event._id,
      });
      if (!deleted) return res.status(404).json({ error: "Speaker not found" });
      await AuditLog.create({
        organizationId: req.user!.organizationId,
        actorId: req.user!.id,
        action: "speaker.deleted",
        entityType: "Speaker",
        entityId: deleted._id,
        metadata: { eventId: event._id, name: deleted.name },
      });
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  },
);

export default router;
