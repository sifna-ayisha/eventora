import { Router } from "express";
import mongoose, { Types } from "mongoose";
import { z } from "zod";
import {
  allowRoles,
  requireAuth,
  requireOrganization,
  type AuthenticatedRequest,
} from "../middleware/auth.js";
import { Organization } from "../models/Organization.js";
import { OrganizationMembership } from "../models/OrganizationMembership.js";
import { User } from "../models/User.js";
import { AuditLog } from "../models/domain.js";

const router = Router();
const idSchema = z.string().refine(Types.ObjectId.isValid);
const orgFields = {
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).min(2).max(70),
  description: z.string().trim().max(2000).default(""),
  logoUrl: z.string().max(500).default(""),
  bannerUrl: z.string().max(500).default(""),
  email: z.union([z.literal(""), z.string().trim().email().max(254)]).default(""),
  phone: z.string().trim().max(40).default(""),
  website: z.string().trim().max(300).default(""),
  address: z.string().trim().max(300).default(""),
  city: z.string().trim().max(120).default(""),
  socialLinks: z.object({
    instagram: z.string().max(300).default(""),
    linkedin: z.string().max(300).default(""),
    x: z.string().max(300).default(""),
  }).default({ instagram: "", linkedin: "", x: "" }),
  timeZone: z.string().trim().min(1).max(80).default("UTC"),
};
const createSchema = z.object(orgFields).omit({ slug: true });
const updateSchema = z.object(orgFields).partial().strict();

router.use(requireAuth);

router.get("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    if (req.user!.role === "SUPER_ADMIN") {
      const organizations = await Organization.find({ status: { $ne: "ARCHIVED" } }).sort({ createdAt: -1 }).lean();
      return res.json({ organizations });
    }
    const memberships = await OrganizationMembership.find({ userId: req.user!.id, isActive: true })
      .populate("organizationId")
      .lean();
    return res.json({ organizations: memberships.map((membership) => membership.organizationId) });
  } catch (error) { return next(error); }
});

router.post("/", allowRoles("ORGANIZATION_ADMIN"), async (req: AuthenticatedRequest, res, next) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return next(parsed.error);
  const slugBase = parsed.data.name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "organization";
  let slug = slugBase;
  try {
    for (let suffix = 2; await Organization.exists({ slug }); suffix += 1) slug = `${slugBase}-${suffix}`;
    const session = await mongoose.startSession();
    let organization: { _id: Types.ObjectId; name: string; slug: string } | undefined;
    try {
      await session.withTransaction(async () => {
        const [created] = await Organization.create([{ ...parsed.data, slug }], { session });
        await OrganizationMembership.create([{
          organizationId: created._id,
          userId: req.user!.id,
          role: "ORGANIZATION_OWNER",
          permissions: ["*"],
          isActive: true,
        }], { session });
        organization = created;
        await AuditLog.create([{
          organizationId: created._id,
          actorId: req.user!.id,
          action: "organization.created",
          resourceType: "Organization",
          resourceId: created._id,
        }], { session });
      });
    } finally { await session.endSession(); }
    if (!organization) return res.status(500).json({ error: "Organization was not created" });
    res.cookie("eventora_active_org", String(organization._id), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 24 * 60 * 60 * 1000,
    });
    return res.status(201).json({ organization });
  } catch (error) { return next(error); }
});

router.get("/:id", async (req: AuthenticatedRequest, res, next) => {
  const parsed = idSchema.safeParse(req.params.id);
  if (!parsed.success) return res.status(404).json({ error: "Organization not found" });
  try {
    const isAdmin = req.user!.role === "SUPER_ADMIN";
    const membership = isAdmin ? true : await OrganizationMembership.exists({ organizationId: parsed.data, userId: req.user!.id, isActive: true });
    if (!membership) return res.status(403).json({ error: "Organization membership required" });
    const organization = await Organization.findById(parsed.data).lean();
    if (!organization || organization.status === "ARCHIVED") return res.status(404).json({ error: "Organization not found" });
    const [owner, events, members] = await Promise.all([
      OrganizationMembership.findOne({ organizationId: parsed.data, role: "ORGANIZATION_OWNER", isActive: true }).populate("userId", "name email").lean(),
      (await import("../models/Event.js")).Event.find({ organizationId: parsed.data }).sort({ startsAt: 1 }).limit(50).select("name slug status startsAt registrationCount").lean(),
      OrganizationMembership.find({ organizationId: parsed.data, isActive: true }).populate("userId", "name email role isActive").lean(),
    ]);
    return res.json({ organization, owner: owner?.userId ?? null, events, members: members.map((member) => ({ id: String(member._id), role: member.role, user: member.userId })) });
  } catch (error) { return next(error); }
});

router.patch("/:id", requireOrganization, allowRoles("ORGANIZATION_ADMIN"), async (req: AuthenticatedRequest, res, next) => {
  const parsedId = idSchema.safeParse(req.params.id);
  const parsed = updateSchema.safeParse(req.body);
  if (!parsedId.success || parsedId.data !== req.user!.organizationId) return res.status(404).json({ error: "Organization not found" });
  if (!parsed.success) return next(parsed.error);
  try {
    const organization = await Organization.findOneAndUpdate(
      { _id: parsedId.data, status: { $ne: "ARCHIVED" } },
      { $set: parsed.data },
      { new: true, runValidators: true },
    ).lean();
    if (!organization) return res.status(404).json({ error: "Organization not found" });
    await AuditLog.create({ organizationId: organization._id, actorId: req.user!.id, action: "organization.updated", resourceType: "Organization", resourceId: organization._id, metadata: { fields: Object.keys(parsed.data) } });
    return res.json({ organization });
  } catch (error) { return next(error); }
});

router.delete("/:id", requireOrganization, allowRoles("ORGANIZATION_ADMIN"), async (req: AuthenticatedRequest, res, next) => {
  const parsed = idSchema.safeParse(req.params.id);
  if (!parsed.success || parsed.data !== req.user!.organizationId) return res.status(404).json({ error: "Organization not found" });
  try {
    const organization = await Organization.findByIdAndUpdate(parsed.data, { status: "ARCHIVED" }, { new: true });
    if (!organization) return res.status(404).json({ error: "Organization not found" });
    await OrganizationMembership.updateMany({ organizationId: parsed.data }, { $set: { isActive: false } });
    const nextMembership = await OrganizationMembership.findOne({ userId: req.user!.id, isActive: true }).sort({ createdAt: 1 }).select("organizationId").lean();
    if (nextMembership) {
      await User.updateOne({ _id: req.user!.id }, { $set: { organizationId: nextMembership.organizationId } });
      res.cookie("eventora_active_org", String(nextMembership.organizationId), {
        httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 24 * 60 * 60 * 1000,
      });
    } else {
      await User.updateOne({ _id: req.user!.id, organizationId: parsed.data }, { $set: { organizationId: null } });
      res.clearCookie("eventora_active_org", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
    }
    await AuditLog.create({ organizationId: parsed.data, actorId: req.user!.id, action: "organization.archived", resourceType: "Organization", resourceId: parsed.data });
    return res.status(204).end();
  } catch (error) { return next(error); }
});

export default router;
