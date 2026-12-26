import { Router, type Response } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createHash, randomBytes } from "node:crypto";
import { Organization } from "../models/Organization.js";
import { User } from "../models/User.js";
import { OrganizationMembership } from "../models/OrganizationMembership.js";
import {
  allowRoles,
  requireAuth,
  type AuthenticatedRequest,
} from "../middleware/auth.js";

const router = Router();
const registerSchema = z.object({
  organizationName: z.string().trim().min(2).max(120),
  organizationSlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .min(2)
    .max(70),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
});
const loginSchema = z.object({
  organizationSlug: z.string().trim().toLowerCase().min(2).max(70),
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});
const profileSchema = z
  .object({ name: z.string().trim().min(2).max(120) })
  .strict();

function setSessionCookie(res: Response, token: string) {
  res.cookie("mmp_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 15 * 60 * 1000,
  });
}

function issueToken(user: { _id: unknown; role: string }) {
  return jwt.sign({ role: user.role }, process.env.JWT_SECRET!, {
    subject: String(user._id),
    expiresIn: (process.env.JWT_EXPIRES_IN ??
      "15m") as jwt.SignOptions["expiresIn"],
    issuer: "eventora-api",
    audience: "eventora-web",
  });
}

router.post("/organizations", async (req, res, next) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return next(parsed.error);
  const input = parsed.data;
  const session = await mongoose.startSession();
  try {
    let result:
      | {
          token: string;
          organization: { id: string; name: string; slug: string };
          user: { id: string; name: string; email: string; role: string };
        }
      | undefined;
    await session.withTransaction(async () => {
      const [organization] = await Organization.create(
        [{ name: input.organizationName, slug: input.organizationSlug }],
        { session },
      );
      const passwordHash = await bcrypt.hash(input.password, 12);
      const [user] = await User.create(
        [
          {
            organizationId: organization._id,
            name: input.name,
            email: input.email.toLowerCase(),
            passwordHash,
            role: "ORGANIZATION_ADMIN",
          },
        ],
        { session },
      );
      await OrganizationMembership.create(
        [
          {
            organizationId: organization._id,
            userId: user._id,
            role: "ORGANIZATION_OWNER",
            permissions: ["*"],
            isActive: true,
          },
        ],
        { session },
      );
      result = {
        token: issueToken(user),
        organization: {
          id: String(organization._id),
          name: organization.name,
          slug: organization.slug,
        },
        user: {
          id: String(user._id),
          name: user.name,
          email: user.email,
          role: user.role,
        },
      };
    });
    if (result) setSessionCookie(res, result.token);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  } finally {
    await session.endSession();
  }
});

router.post("/login", async (req, res, next) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return next(parsed.error);
  try {
    const organization = await Organization.findOne({
      slug: parsed.data.organizationSlug,
      status: "ACTIVE",
    })
      .select("_id name slug")
      .lean();
    if (!organization)
      return res
        .status(401)
        .json({ error: "Invalid email, password, or workspace" });
    const user = await User.findOne({
      organizationId: organization._id,
      email: parsed.data.email.toLowerCase(),
      isActive: true,
    }).select("+passwordHash name email role");
    if (
      !user ||
      !(await bcrypt.compare(parsed.data.password, user.passwordHash))
    )
      return res
        .status(401)
        .json({ error: "Invalid email, password, or workspace" });
    const token = issueToken(user);
    setSessionCookie(res, token);
    return res.json({
      token,
      organization: {
        id: String(organization._id),
        name: organization.name,
        slug: organization.slug,
      },
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/customers", async (req, res, next) => {
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().email().max(254),
      password: z.string().min(12).max(128),
    })
    .safeParse(req.body);
  if (!parsed.success) return next(parsed.error);
  try {
    const existing = await User.exists({
      role: "CUSTOMER",
      email: parsed.data.email.toLowerCase(),
    });
    if (existing)
      return res
        .status(409)
        .json({ error: "An account with this email already exists" });
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const user = await User.create({
      organizationId: null,
      name: parsed.data.name,
      email: parsed.data.email.toLowerCase(),
      passwordHash,
      role: "CUSTOMER",
    });
    const token = issueToken(user);
    setSessionCookie(res, token);
    return res.status(201).json({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/customers/login", async (req, res, next) => {
  const parsed = z
    .object({
      email: z.string().trim().email().max(254),
      password: z.string().min(1).max(128),
    })
    .safeParse(req.body);
  if (!parsed.success) return next(parsed.error);
  try {
    const user = await User.findOne({
      role: "CUSTOMER",
      email: parsed.data.email.toLowerCase(),
      isActive: true,
    }).select("+passwordHash name email role");
    if (
      !user ||
      !(await bcrypt.compare(parsed.data.password, user.passwordHash))
    )
      return res.status(401).json({ error: "Invalid email or password" });
    const token = issueToken(user);
    setSessionCookie(res, token);
    return res.json({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/customers/logout", (_req, res) => {
  res.clearCookie("mmp_session", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
  return res.status(204).end();
});

router.get(
  "/customers/me",
  requireAuth,
  allowRoles("CUSTOMER"),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const user = await User.findById(req.user!.id)
        .select("name email role notificationPreferences")
        .lean();
      if (!user) return res.status(404).json({ error: "Profile not found" });
      return res.json({
        user: {
          id: String(user._id),
          name: user.name,
          email: user.email,
          role: user.role,
          notificationPreferences: user.notificationPreferences,
        },
      });
    } catch (error) {
      return next(error);
    }
  },
);

router.patch(
  "/customers/me",
  requireAuth,
  allowRoles("CUSTOMER"),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const user = await User.findOneAndUpdate(
        { _id: req.user!.id, role: "CUSTOMER" },
        { $set: { name: parsed.data.name } },
        { new: true },
      ).select("name email role");
      if (!user) return res.status(404).json({ error: "Profile not found" });
      return res.json({
        user: {
          id: String(user._id),
          name: user.name,
          email: user.email,
          role: user.role,
        },
      });
    } catch (error) {
      return next(error);
    }
  },
);

router.get("/me", requireAuth, (req: AuthenticatedRequest, res) =>
  res.json({ user: req.user }),
);

router.get(
  "/portal/session",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    if (!req.user)
      return res.status(401).json({ error: "Authentication required" });
    const defaultPath =
      req.user.role === "SUPER_ADMIN"
        ? "/admin/dashboard"
        : req.user.role === "CUSTOMER"
          ? "/client/dashboard"
          : "/organizer/dashboard";
    const memberships =
      req.user.role === "CUSTOMER" || req.user.role === "SUPER_ADMIN"
        ? []
        : await OrganizationMembership.find({
            userId: req.user.id,
            isActive: true,
          })
            .populate("organizationId", "name slug logoUrl plan")
            .lean();
    return res.json({
      user: req.user,
      activeOrganizationId: req.user.organizationId,
      memberships,
      redirectTo: defaultPath,
    });
  },
);

router.post(
  "/portal/switch-organization",
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = z
      .object({ organizationId: z.string().regex(/^[a-f\d]{24}$/i) })
      .safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      if (!req.user || req.user.role === "CUSTOMER")
        return res
          .status(403)
          .json({ error: "Organization context unavailable" });
      if (req.user.role === "SUPER_ADMIN") {
        res.cookie("eventora_active_org", parsed.data.organizationId, {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: 24 * 60 * 60 * 1000,
        });
        return res.json({ activeOrganizationId: parsed.data.organizationId });
      }
      const membership = await OrganizationMembership.findOne({
        organizationId: parsed.data.organizationId,
        userId: req.user.id,
        isActive: true,
      }).populate("organizationId", "name slug logoUrl plan");
      if (!membership)
        return res
          .status(403)
          .json({ error: "Organization membership required" });
      res.cookie("eventora_active_org", parsed.data.organizationId, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 24 * 60 * 60 * 1000,
      });
      return res.json({
        activeOrganizationId: parsed.data.organizationId,
        organization: membership.organizationId,
      });
    } catch (error) {
      return next(error);
    }
  },
);

router.post("/portal/login", async (req, res, next) => {
  const parsed = z
    .object({
      email: z.string().trim().email().max(254),
      password: z.string().min(1).max(128),
      portal: z.enum(["SUPER_ADMIN", "ORGANIZER", "CLIENT"]),
    })
    .safeParse(req.body);
  if (!parsed.success) return next(parsed.error);
  try {
    const roleFilter: Record<string, unknown> =
      parsed.data.portal === "SUPER_ADMIN"
        ? { role: "SUPER_ADMIN" }
        : parsed.data.portal === "CLIENT"
          ? { role: "CUSTOMER" }
          : {
              role: {
                $in: ["ORGANIZATION_ADMIN", "EVENT_MANAGER", "VOLUNTEER"],
              },
            };
    const user = await User.findOne({
      ...roleFilter,
      email: parsed.data.email.toLowerCase(),
      isActive: true,
    }).select("+passwordHash name email role organizationId");
    if (
      !user ||
      !(await bcrypt.compare(parsed.data.password, user.passwordHash))
    )
      return res.status(401).json({ error: "Invalid email or password" });
    if (parsed.data.portal === "ORGANIZER") {
      const membership = await OrganizationMembership.findOne({
        userId: user._id,
        isActive: true,
      }).select("organizationId");
      if (!membership)
        return res.status(403).json({ error: "Organizer membership required" });
    }
    const token = issueToken(user);
    setSessionCookie(res, token);
    return res.json({
      token,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
      },
      redirectTo:
        parsed.data.portal === "SUPER_ADMIN"
          ? "/admin/dashboard"
          : parsed.data.portal === "CLIENT"
            ? "/client/dashboard"
            : "/organizer/dashboard",
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/forgot-password", async (req, res, next) => {
  const parsed = z
    .object({ email: z.string().trim().email().max(254) })
    .safeParse(req.body);
  if (!parsed.success) return next(parsed.error);
  try {
    const user = await User.findOne({
      email: parsed.data.email.toLowerCase(),
      isActive: true,
    }).select("+passwordResetTokenHash +passwordResetExpiresAt");
    if (user) {
      const token = randomBytes(32).toString("base64url");
      await User.updateOne(
        { _id: user._id },
        {
          $set: {
            passwordResetTokenHash: createHash("sha256")
              .update(token)
              .digest("hex"),
            passwordResetExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
          },
        },
      );
      if (process.env.PASSWORD_RESET_PUBLIC_URL)
        console.info("Password reset requested", {
          email: user.email,
          resetUrl: `${process.env.PASSWORD_RESET_PUBLIC_URL}?token=${token}`,
        });
    }
    return res.json({
      message:
        "If the account exists, password reset instructions will be sent",
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/reset-password", async (req, res, next) => {
  const parsed = z
    .object({
      token: z.string().min(32).max(256),
      password: z.string().min(12).max(128),
    })
    .safeParse(req.body);
  if (!parsed.success) return next(parsed.error);
  try {
    const tokenHash = createHash("sha256")
      .update(parsed.data.token)
      .digest("hex");
    const user = await User.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
      isActive: true,
    }).select("+passwordResetTokenHash +passwordResetExpiresAt");
    if (!user)
      return res
        .status(400)
        .json({ error: "Reset token is invalid or expired" });
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          passwordHash: await bcrypt.hash(parsed.data.password, 12),
          passwordResetTokenHash: null,
          passwordResetExpiresAt: null,
        },
      },
    );
    return res.json({ message: "Password reset successfully" });
  } catch (error) {
    return next(error);
  }
});

router.post("/verify-email", async (req, res, next) => {
  const parsed = z
    .object({ token: z.string().min(32).max(256) })
    .safeParse(req.body);
  if (!parsed.success) return next(parsed.error);
  try {
    const tokenHash = createHash("sha256")
      .update(parsed.data.token)
      .digest("hex");
    const user = await User.findOneAndUpdate(
      { emailVerificationTokenHash: tokenHash, isActive: true },
      { $set: { emailVerified: true, emailVerificationTokenHash: null } },
      { new: true },
    );
    if (!user)
      return res.status(400).json({ error: "Verification token is invalid" });
    return res.json({ message: "Email verified successfully" });
  } catch (error) {
    return next(error);
  }
});

export default router;
