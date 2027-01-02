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
import { EventRegistration, Notification, Program } from "../models/domain.js";

const router = Router();
const editableRoles = ["ORGANIZATION_ADMIN", "EVENT_MANAGER"] as const;

const programSchema = z
  .object({
    title: z.string().trim().min(1).max(180),
    category: z.string().trim().min(1).max(80).optional().default("OTHER"),
    topic: z.string().trim().max(160).optional().default(""),
    description: z.string().max(2000).optional().default(""),
    startsAt: z.string().min(1),
    endsAt: z.string().min(1),
    venue: z.string().trim().max(160).optional().default(""),
    stage: z.string().trim().max(120).optional().default(""),
    responsibleStaff: z.string().trim().max(160).optional().default(""),
    capacity: z.coerce.number().int().min(1).max(1_000_000).optional(),
    status: z
      .enum(["PLANNED", "ONGOING", "COMPLETED", "CANCELLED"])
      .optional()
      .default("PLANNED"),
    internalNotes: z.string().max(2000).optional().default(""),
    isPublic: z.boolean().optional().default(true),
    allowOverlap: z.boolean().optional().default(false),
    order: z.coerce.number().int().min(0).max(10_000).optional().default(0),
    speakerIds: z
      .array(z.string().refine((v) => Types.ObjectId.isValid(v)))
      .optional()
      .default([]),
  })
  .refine(
    (data) => new Date(data.endsAt).getTime() > new Date(data.startsAt).getTime(),
    { message: "End time must be after start time", path: ["endsAt"] },
  );

const programPatchSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  category: z.string().trim().min(1).max(80).optional(),
  topic: z.string().trim().max(160).optional(),
  description: z.string().max(2000).optional(),
  startsAt: z.string().min(1).optional(),
  endsAt: z.string().min(1).optional(),
  venue: z.string().trim().max(160).optional(),
  stage: z.string().trim().max(120).optional(),
  responsibleStaff: z.string().trim().max(160).optional(),
  capacity: z.coerce.number().int().min(1).max(1_000_000).optional(),
  status: z.enum(["PLANNED", "ONGOING", "COMPLETED", "CANCELLED"]).optional(),
  internalNotes: z.string().max(2000).optional(),
  isPublic: z.boolean().optional(),
  allowOverlap: z.boolean().optional(),
  order: z.coerce.number().int().min(0).max(10_000).optional(),
});

async function ensureEventOwned(req: AuthenticatedRequest, eventId: string) {
  if (!Types.ObjectId.isValid(eventId)) return null;
  return Event.findOne({
    _id: eventId,
    organizationId: req.user!.organizationId,
  })
    .select("_id name")
    .lean();
}

async function findScheduleConflict(params: {
  organizationId: string;
  eventId: Types.ObjectId;
  startsAt: Date;
  endsAt: Date;
  stage: string;
  venue: string;
  excludeId?: string;
}) {
  const location = params.stage || params.venue;
  if (!location) return null;

  const query: Record<string, unknown> = {
    organizationId: params.organizationId,
    eventId: params.eventId,
    status: { $ne: "CANCELLED" },
    allowOverlap: { $ne: true },
    startsAt: { $lt: params.endsAt },
    endsAt: { $gt: params.startsAt },
    $or: params.stage
      ? [{ stage: params.stage }]
      : [{ venue: params.venue, stage: "" }],
  };
  if (params.excludeId && Types.ObjectId.isValid(params.excludeId)) {
    query._id = { $ne: new Types.ObjectId(params.excludeId) };
  }
  return Program.findOne(query).select("title startsAt endsAt stage venue").lean();
}

// --- Public Event Schedule (no internal notes, staff, or private contact info) ---
router.get("/public/:slug/schedule", async (req, res, next) => {
  try {
    const slug = String(req.params.slug || "").toLowerCase();
    const event = await Event.findOne({
      slug,
      status: "PUBLISHED",
      visibility: "PUBLIC",
    })
      .select("_id name startsAt endsAt timeZone")
      .lean();
    if (!event) return res.status(404).json({ error: "Event not found" });

    const programs = await Program.find({
      eventId: event._id,
      isPublic: true,
      status: { $ne: "CANCELLED" },
    })
      .select("title category topic description startsAt endsAt venue stage status order capacity")
      .sort({ startsAt: 1, order: 1 })
      .lean();

    return res.json({ event, programs });
  } catch (error) {
    return next(error);
  }
});

// --- Authenticated Organizer / Staff Endpoints ---
router.use(requireAuth, requireOrganization);

router.get(
  "/:eventId/programs",
  allowRoles("ORGANIZATION_ADMIN", "EVENT_MANAGER", "VOLUNTEER"),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });

      const programs = await Program.find({
        organizationId: req.user!.organizationId,
        eventId: event._id,
      })
        .sort({ startsAt: 1, order: 1 })
        .lean();

      return res.json({ programs });
    } catch (error) {
      return next(error);
    }
  },
);

router.post(
  "/:eventId/programs",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = programSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });

      const startsAt = new Date(parsed.data.startsAt);
      const endsAt = new Date(parsed.data.endsAt);

      if (!parsed.data.allowOverlap && parsed.data.status !== "CANCELLED") {
        const conflict = await findScheduleConflict({
          organizationId: req.user!.organizationId!,
          eventId: event._id as Types.ObjectId,
          startsAt,
          endsAt,
          stage: parsed.data.stage,
          venue: parsed.data.venue,
        });
        if (conflict) {
          return res.status(409).json({
            error: `Schedule conflict with "${conflict.title}" in the same stage/venue.`,
            conflict,
          });
        }
      }

      const program = await Program.create({
        ...parsed.data,
        organizationId: req.user!.organizationId,
        eventId: event._id,
        startsAt,
        endsAt,
      });

      return res.status(201).json({ program });
    } catch (error) {
      return next(error);
    }
  },
);

router.patch(
  "/:eventId/programs/:programId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = programPatchSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });
      if (!Types.ObjectId.isValid(String(req.params.programId)))
        return res.status(404).json({ error: "Program not found" });

      const existing = await Program.findOne({
        _id: req.params.programId,
        organizationId: req.user!.organizationId,
        eventId: event._id,
      });
      if (!existing) return res.status(404).json({ error: "Program not found" });

      const startsAt = parsed.data.startsAt
        ? new Date(parsed.data.startsAt)
        : existing.startsAt;
      const endsAt = parsed.data.endsAt
        ? new Date(parsed.data.endsAt)
        : existing.endsAt;
      if (endsAt.getTime() <= startsAt.getTime()) {
        return res.status(400).json({ error: "End time must be after start time" });
      }

      const stage = parsed.data.stage ?? existing.stage;
      const venue = parsed.data.venue ?? existing.venue;
      const allowOverlap = parsed.data.allowOverlap ?? existing.allowOverlap;
      const status = parsed.data.status ?? existing.status;

      if (!allowOverlap && status !== "CANCELLED") {
        const conflict = await findScheduleConflict({
          organizationId: req.user!.organizationId!,
          eventId: event._id as Types.ObjectId,
          startsAt,
          endsAt,
          stage,
          venue,
          excludeId: String(existing._id),
        });
        if (conflict) {
          return res.status(409).json({
            error: `Schedule conflict with "${conflict.title}" in the same stage/venue.`,
            conflict,
          });
        }
      }

      Object.assign(existing, parsed.data, { startsAt, endsAt });
      await existing.save();

      return res.json({ program: existing });
    } catch (error) {
      return next(error);
    }
  },
);

router.delete(
  "/:eventId/programs/:programId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });
      if (!Types.ObjectId.isValid(String(req.params.programId)))
        return res.status(404).json({ error: "Program not found" });

      const deleted = await Program.findOneAndDelete({
        _id: req.params.programId,
        organizationId: req.user!.organizationId,
        eventId: event._id,
      }).lean();
      if (!deleted) return res.status(404).json({ error: "Program not found" });

      return res.json({ ok: true });
    } catch (error) {
      return next(error);
    }
  },
);

router.post(
  "/:eventId/programs/:programId/remind",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const event = await ensureEventOwned(req, String(req.params.eventId));
      if (!event) return res.status(404).json({ error: "Event not found" });
      if (!Types.ObjectId.isValid(String(req.params.programId)))
        return res.status(404).json({ error: "Program not found" });

      const program = await Program.findOne({
        _id: req.params.programId,
        organizationId: req.user!.organizationId,
        eventId: event._id,
      }).lean();
      if (!program) return res.status(404).json({ error: "Program not found" });

      const registrations = await EventRegistration.find({
        organizationId: req.user!.organizationId,
        eventId: event._id,
        status: "CONFIRMED",
      })
        .select("customerId")
        .lean();

      let queued = 0;
      for (const reg of registrations) {
        const dedupeKey = `program-reminder:${program._id}:${reg.customerId}`;
        const result = await Notification.updateOne(
          { organizationId: req.user!.organizationId, dedupeKey },
          {
            $setOnInsert: {
              organizationId: req.user!.organizationId,
              userId: reg.customerId,
              eventId: event._id,
              type: "PROGRAM_REMINDER",
              channel: "EMAIL",
              status: "QUEUED",
              dedupeKey,
              scheduledAt: new Date(),
            },
          },
          { upsert: true },
        );
        if (result.upsertedCount > 0) queued += 1;
      }

      return res.json({
        ok: true,
        queued,
        totalRecipients: registrations.length,
      });
    } catch (error) {
      return next(error);
    }
  },
);

export default router;
