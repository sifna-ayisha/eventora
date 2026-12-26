import { Router } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { Organization } from "../models/Organization.js";
import { User } from "../models/User.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";

const router = Router();
const registerSchema = z.object({
  organizationName: z.string().trim().min(2).max(120),
  organizationSlug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).min(2).max(70),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
});
const loginSchema = z.object({ organizationSlug: z.string().trim().toLowerCase().min(2).max(70), email: z.string().trim().email().max(254), password: z.string().min(1).max(128) });

function issueToken(user: { _id: unknown; role: string }) {
  return jwt.sign({ role: user.role }, process.env.JWT_SECRET!, { subject: String(user._id), expiresIn: (process.env.JWT_EXPIRES_IN ?? "15m") as jwt.SignOptions["expiresIn"], issuer: "makemypass-api", audience: "makemypass-web" });
}

router.post("/organizations", async (req, res, next) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return next(parsed.error);
  const input = parsed.data;
  const session = await mongoose.startSession();
  try {
    let result: { token: string; organization: { id: string; name: string; slug: string }; user: { id: string; name: string; email: string; role: string } } | undefined;
    await session.withTransaction(async () => {
      const [organization] = await Organization.create([{ name: input.organizationName, slug: input.organizationSlug }], { session });
      const passwordHash = await bcrypt.hash(input.password, 12);
      const [user] = await User.create([{ organizationId: organization._id, name: input.name, email: input.email.toLowerCase(), passwordHash, role: "ORGANIZATION_ADMIN" }], { session });
      result = { token: issueToken(user), organization: { id: String(organization._id), name: organization.name, slug: organization.slug }, user: { id: String(user._id), name: user.name, email: user.email, role: user.role } };
    });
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
    const organization = await Organization.findOne({ slug: parsed.data.organizationSlug, status: "ACTIVE" }).select("_id name slug").lean();
    if (!organization) return res.status(401).json({ error: "Invalid email, password, or workspace" });
    const user = await User.findOne({ organizationId: organization._id, email: parsed.data.email.toLowerCase(), isActive: true }).select("+passwordHash name email role");
    if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) return res.status(401).json({ error: "Invalid email, password, or workspace" });
    return res.json({ token: issueToken(user), organization: { id: String(organization._id), name: organization.name, slug: organization.slug }, user: { id: String(user._id), name: user.name, email: user.email, role: user.role } });
  } catch (error) {
    return next(error);
  }
});

router.get("/me", requireAuth, (req: AuthenticatedRequest, res) => res.json({ user: req.user }));
export default router;
