import { Router } from "express";
import { z } from "zod";
import {
  allowRoles,
  requireAuth,
  type AuthenticatedRequest,
} from "../middleware/auth.js";
import { Organization } from "../models/Organization.js";
import { User } from "../models/User.js";
import { Event } from "../models/Event.js";
import { CheckIn, EventRegistration, Ticket } from "../models/domain.js";
import { Types } from "mongoose";
import { AuditLog } from "../models/domain.js";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { OrganizationMembership } from "../models/OrganizationMembership.js";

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
    const status = ["ACTIVE", "SUSPENDED", "ARCHIVED"].includes(String(req.query.status)) ? String(req.query.status) : "";
    const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const filter = search
      ? {
          $or: [
            { name: { $regex: safeSearch, $options: "i" } },
            { slug: { $regex: safeSearch, $options: "i" } },
          ],
        }
      : {};
    if (status) Object.assign(filter, { status });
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

router.post("/organizations", async (req: AuthenticatedRequest, res, next) => {
  const parsed = z.object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(2000).default(""),
    contactEmail: z.union([z.literal(""), z.string().trim().email().max(254)]).default(""),
    phone: z.string().trim().max(40).default(""),
    city: z.string().trim().max(120).default(""),
    plan: z.enum(["FREE", "STARTER", "PROFESSIONAL", "ENTERPRISE"]).default("FREE"),
    ownerName: z.string().trim().min(2).max(120),
    ownerEmail: z.string().trim().email().max(254),
    ownerPassword: z.string().min(12).max(128),
  }).strict().safeParse(req.body);
  if (!parsed.success) return next(parsed.error);
  const input = parsed.data;
  const slugBase = input.name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "organization";
  let session: mongoose.ClientSession | undefined;
  let supportsTransactions = false;
  let createdOrganizationId: Types.ObjectId | undefined;
  let createdOwnerId: Types.ObjectId | undefined;
  try {
    let result: { organization: object; owner: { id: string; name: string; email: string } } | undefined;
    const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
    supportsTransactions = Boolean(hello.setName || hello.msg === "isdbgrid");
    const createRecords = async (activeSession?: mongoose.ClientSession) => {
      let slug = slugBase;
      for (let suffix = 2; await Organization.exists({ slug }).session(activeSession ?? null); suffix += 1) {
        slug = `${slugBase}-${suffix}`;
      }
      const existingOwner = await User.exists({ email: input.ownerEmail.toLowerCase(), role: { $in: ["ORGANIZATION_ADMIN", "EVENT_MANAGER", "VOLUNTEER"] } }).session(activeSession ?? null);
      if (existingOwner) throw Object.assign(new Error("This owner email already belongs to a workspace account"), { status: 409 });
      const options = activeSession ? { session: activeSession } : undefined;
      const [organization] = await Organization.create([{
        name: input.name,
        slug,
        description: input.description,
        email: input.contactEmail.toLowerCase(),
        phone: input.phone,
        city: input.city,
        plan: input.plan,
      }], options);
      createdOrganizationId = organization._id;
      const [owner] = await User.create([{
        organizationId: organization._id,
        name: input.ownerName,
        email: input.ownerEmail.toLowerCase(),
        passwordHash: await bcrypt.hash(input.ownerPassword, 12),
        role: "ORGANIZATION_ADMIN",
      }], options);
      createdOwnerId = owner._id;
      await OrganizationMembership.create([{
        organizationId: organization._id,
        userId: owner._id,
        role: "ORGANIZATION_OWNER",
        permissions: ["*"],
        isActive: true,
      }], options);
      await AuditLog.create([{
        organizationId: organization._id,
        actorId: req.user!.id,
        action: "organization.created.by_platform_admin",
        resourceType: "Organization",
        resourceId: organization._id,
      }], options);
      result = {
        organization: organization.toObject(),
        owner: { id: String(owner._id), name: owner.name, email: owner.email },
      };
    };
    if (supportsTransactions) {
      session = await mongoose.startSession();
      await session.withTransaction(() => createRecords(session));
    } else {
      try {
        await createRecords();
      } catch (error) {
        if (createdOrganizationId) {
          await Promise.all([
            OrganizationMembership.deleteMany({ organizationId: createdOrganizationId }),
            AuditLog.deleteMany({ organizationId: createdOrganizationId, action: "organization.created.by_platform_admin" }),
            Organization.deleteOne({ _id: createdOrganizationId }),
          ]);
        }
        if (createdOwnerId) await User.deleteOne({ _id: createdOwnerId });
        throw error;
      }
    }
    if (!result) return res.status(500).json({ error: "Organization was not created" });
    return res.status(201).json(result);
  } catch (error) {
    if (typeof error === "object" && error && "status" in error && error.status === 409) {
      return res.status(409).json({ error: error instanceof Error ? error.message : "Owner email is already in use" });
    }
    return next(error);
  }
  finally { await session?.endSession(); }
});

router.get("/organizations/:id", async (req: AuthenticatedRequest, res, next) => {
  const id = typeof req.params.id === "string" ? req.params.id : "";
  if (!Types.ObjectId.isValid(id)) return res.status(404).json({ error: "Organization not found" });
  try {
    const organization = await Organization.findById(id).lean();
    if (!organization) return res.status(404).json({ error: "Organization not found" });
    const [owner, events, users, activity, eventCount, registrationCount] = await Promise.all([
      (await import("../models/OrganizationMembership.js")).OrganizationMembership.findOne({ organizationId: organization._id, role: "ORGANIZATION_OWNER", isActive: true }).populate("userId", "name email").lean(),
      Event.find({ organizationId: organization._id }).sort({ startsAt: -1 }).limit(30).select("name slug status visibility startsAt registrationCount").lean(),
      User.countDocuments({ organizationId: organization._id, isActive: true }),
      AuditLog.find({ organizationId: organization._id }).sort({ createdAt: -1 }).limit(20).lean(),
      Event.countDocuments({ organizationId: organization._id }),
      EventRegistration.countDocuments({ organizationId: organization._id, status: "CONFIRMED" }),
    ]);
    return res.json({ organization, owner: owner?.userId ?? null, events, users, eventCount, registrationCount, activity });
  } catch (error) { return next(error); }
});

router.patch("/organizations/:id", async (req: AuthenticatedRequest, res, next) => {
  const id = typeof req.params.id === "string" ? req.params.id : "";
  if (!Types.ObjectId.isValid(id)) return res.status(404).json({ error: "Organization not found" });
  const parsed = z.object({
    status: z.enum(["ACTIVE", "SUSPENDED", "ARCHIVED"]).optional(),
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(2000).optional(),
    email: z.union([z.literal(""), z.string().trim().email().max(254)]).optional(),
    phone: z.string().trim().max(40).optional(),
    website: z.string().trim().max(300).optional(),
    address: z.string().trim().max(300).optional(),
    city: z.string().trim().max(120).optional(),
    plan: z.enum(["FREE", "STARTER", "PROFESSIONAL", "ENTERPRISE"]).optional(),
  }).strict().safeParse(req.body);
  if (!parsed.success) return next(parsed.error);
  const updates = Object.fromEntries(
    Object.entries(parsed.data).filter(([, value]) => value !== undefined),
  );
  if (typeof updates.email === "string") {
    updates.email = updates.email.toLowerCase();
  }
  try {
    const organization = await Organization.findByIdAndUpdate(id, updates, { new: true, runValidators: true });
    if (!organization) return res.status(404).json({ error: "Organization not found" });
    await AuditLog.create({
      organizationId: organization._id,
      actorId: req.user!.id,
      action: parsed.data.status ? `organization.${parsed.data.status.toLowerCase()}` : "organization.updated.by_platform_admin",
      resourceType: "Organization",
      resourceId: organization._id,
    });
    return res.json({ organization });
  } catch (error) { return next(error); }
});

router.delete("/organizations/:id", async (req: AuthenticatedRequest, res, next) => {
  const id = typeof req.params.id === "string" ? req.params.id : "";
  if (!Types.ObjectId.isValid(id)) return res.status(404).json({ error: "Organization not found" });
  try {
    const organization = await Organization.findById(id).lean();
    if (!organization) return res.status(404).json({ error: "Organization not found" });
    await Promise.all([
      EventRegistration.deleteMany({ organizationId: organization._id }),
      Ticket.deleteMany({ organizationId: organization._id }),
      CheckIn.deleteMany({ organizationId: organization._id }),
      Event.deleteMany({ organizationId: organization._id }),
      OrganizationMembership.deleteMany({ organizationId: organization._id }),
      AuditLog.deleteMany({ organizationId: organization._id }),
      User.updateMany({ organizationId: organization._id, role: { $ne: "SUPER_ADMIN" } }, { $set: { isActive: false } }),
      Organization.deleteOne({ _id: organization._id }),
    ]);
    return res.json({ deleted: true, id: String(organization._id) });
  } catch (error) { return next(error); }
});

router.get("/events", async (req: AuthenticatedRequest, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
    const status = ["DRAFT", "PUBLISHED", "CANCELLED", "COMPLETED", "ARCHIVED"].includes(String(req.query.status)) ? String(req.query.status) : "";
    const organizationId = typeof req.query.organization === "string" && Types.ObjectId.isValid(req.query.organization) ? req.query.organization : "";
    const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const filter = {
      ...(status ? { status } : {}),
      ...(organizationId ? { organizationId } : {}),
      ...(search ? { $or: [{ name: { $regex: safeSearch, $options: "i" } }, { slug: { $regex: safeSearch, $options: "i" } }] } : {}),
    };
    const [events, total] = await Promise.all([
      Event.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).select("name slug status visibility startsAt registrationCount organizationId").populate("organizationId", "name slug").lean(),
      Event.countDocuments(filter),
    ]);
    return res.json({ events, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { return next(error); }
});

router.get("/users", async (req: AuthenticatedRequest, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
    const roleValue = String(req.query.role);
    const role = (["SUPER_ADMIN", "ORGANIZATION_ADMIN", "EVENT_MANAGER", "VOLUNTEER", "CUSTOMER"] as const).find((value) => value === roleValue) || "";
    const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const filter = { ...(role ? { role } : {}), ...(search ? { $or: [{ name: { $regex: safeSearch, $options: "i" } }, { email: { $regex: safeSearch, $options: "i" } }] } : {}) };
    const [users, total] = await Promise.all([
      User.find(filter).select("name email role organizationId isActive emailVerified createdAt").sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate("organizationId", "name slug").lean(),
      User.countDocuments(filter),
    ]);
    return res.json({ users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { return next(error); }
});

router.get("/settings", async (_req: AuthenticatedRequest, res) => {
  return res.json({ settings: {
    email: { enabled: Boolean(process.env.EMAIL_FROM && process.env.RESEND_API_KEY), from: process.env.EMAIL_FROM || "Not configured" },
    payments: { enabled: Boolean(process.env.PAYMENT_PROVIDER_KEY) },
    uploads: { provider: "local", enabled: true },
    queue: { enabled: Boolean(process.env.REDIS_URL) },
  } });
});

export default router;
