import { Router } from "express";
import { Types } from "mongoose";
import { CreateEventSchema } from "@makemypass/shared";
import { z } from "zod";
import { Event } from "../models/Event.js";
import { allowRoles, requireAuth, requireOrganization, type AuthenticatedRequest } from "../middleware/auth.js";

const router = Router();
const editableRoles = ["ORGANIZATION_ADMIN", "EVENT_MANAGER"] as const;
const idSchema = z.string().refine(Types.ObjectId.isValid, "Invalid event ID");
const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

router.get("/public/:slug", async (req, res, next) => {
  try {
    const event = await Event.findOne({ slug: req.params.slug, status: "PUBLISHED", visibility: "PUBLIC" }).select("name slug description category bannerUrl startsAt endsAt timeZone venue locationUrl capacity registrationCount ticketCategories registrationFields registrationsEnabled registrationClosesAt").lean();
    if (!event) return res.status(404).json({ error: "Event not found" });
    return res.json({ event });
  } catch (error) { return next(error); }
});

router.use(requireAuth, requireOrganization);

router.get("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const scope = req.user!.role === "EVENT_MANAGER" ? { _id: { $in: req.user!.assignedEventIds } } : {};
    const events = await Event.find({ organizationId: req.user!.organizationId, ...scope }).sort({ startsAt: 1 }).limit(100).lean();
    return res.json({ events });
  } catch (error) { return next(error); }
});

router.post("/", allowRoles(...editableRoles), async (req: AuthenticatedRequest, res, next) => {
  const parsed = CreateEventSchema.safeParse(req.body);
  if (!parsed.success) return next(parsed.error);
  try {
    const input = parsed.data;
    const baseSlug = input.slug || slugify(input.name);
    const event = await Event.create({ ...input, slug: baseSlug, organizationId: req.user!.organizationId, createdBy: req.user!.id });
    return res.status(201).json({ event });
  } catch (error) { return next(error); }
});

router.get("/:id", async (req: AuthenticatedRequest, res, next) => {
  const parsedId = idSchema.safeParse(req.params.id);
  if (!parsedId.success) return res.status(404).json({ error: "Event not found" });
  try {
    const filter = { _id: parsedId.data, organizationId: req.user!.organizationId, ...(req.user!.role === "EVENT_MANAGER" ? { _id: { $in: req.user!.assignedEventIds, $eq: parsedId.data } } : {}) };
    const event = await Event.findOne(filter).lean();
    if (!event) return res.status(404).json({ error: "Event not found" });
    return res.json({ event });
  } catch (error) { return next(error); }
});

router.put("/:id", allowRoles(...editableRoles), async (req: AuthenticatedRequest, res, next) => {
  const parsedId = idSchema.safeParse(req.params.id);
  const parsed = CreateEventSchema.safeParse(req.body);
  if (!parsedId.success) return res.status(404).json({ error: "Event not found" });
  if (!parsed.success) return next(parsed.error);
  try {
    const assignment = req.user!.role === "EVENT_MANAGER" ? { _id: { $in: req.user!.assignedEventIds, $eq: parsedId.data } } : {};
    const event = await Event.findOneAndUpdate({ _id: parsedId.data, organizationId: req.user!.organizationId, ...assignment }, parsed.data, { new: true, runValidators: true }).lean();
    if (!event) return res.status(404).json({ error: "Event not found" });
    return res.json({ event });
  } catch (error) { return next(error); }
});

router.delete("/:id", allowRoles("ORGANIZATION_ADMIN"), async (req: AuthenticatedRequest, res, next) => {
  const parsedId = idSchema.safeParse(req.params.id);
  if (!parsedId.success) return res.status(404).json({ error: "Event not found" });
  try {
    const result = await Event.deleteOne({ _id: parsedId.data, organizationId: req.user!.organizationId });
    if (!result.deletedCount) return res.status(404).json({ error: "Event not found" });
    return res.status(204).end();
  } catch (error) { return next(error); }
});

export default router;
