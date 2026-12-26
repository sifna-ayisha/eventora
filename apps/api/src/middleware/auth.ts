import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import mongoose, { Types } from "mongoose";
import { User } from "../models/User.js";
import { OrganizationMembership } from "../models/OrganizationMembership.js";
import { Organization } from "../models/Organization.js";

export interface SessionUser {
  id: string;
  organizationId: string | null;
  role:
    | "SUPER_ADMIN"
    | "ORGANIZATION_ADMIN"
    | "EVENT_MANAGER"
    | "VOLUNTEER"
    | "CUSTOMER";
  assignedEventIds: string[];
}

export interface AuthenticatedRequest extends Request {
  user?: SessionUser;
}

function sessionToken(req: Request) {
  const authorization = req.header("authorization");
  if (authorization?.startsWith("Bearer ")) return authorization.slice(7);
  const cookie = req
    .header("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("mmp_session="));
  if (!cookie) return undefined;
  try {
    return decodeURIComponent(cookie.slice("mmp_session=".length));
  } catch {
    return undefined;
  }
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const token = sessionToken(req);
    if (!token)
      return res.status(401).json({ error: "Authentication required" });
    const payload = jwt.verify(
      token,
      process.env.JWT_SECRET!,
    ) as jwt.JwtPayload;
    if (typeof payload.sub !== "string" || !Types.ObjectId.isValid(payload.sub))
      return res.status(401).json({ error: "Invalid session" });
    const user = await User.findById(payload.sub)
      .select("organizationId role assignedEventIds isActive")
      .lean();
    if (!user || !user.isActive)
      return res.status(401).json({ error: "Invalid session" });
    const activeOrganizationHeader = req.header("x-organization-id");
    const activeOrganizationCookie = req
      .header("cookie")
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith("eventora_active_org="));
    const activeOrganizationCookieValue = activeOrganizationCookie?.slice(
      "eventora_active_org=".length,
    );
    let organizationId = user.organizationId
      ? String(user.organizationId)
      : null;
    if (user.role !== "CUSTOMER" && user.role !== "SUPER_ADMIN") {
      const requested =
        activeOrganizationHeader || activeOrganizationCookieValue;
      if (requested && Types.ObjectId.isValid(requested)) {
        const membership = await OrganizationMembership.findOne({
          organizationId: requested,
          userId: payload.sub,
          isActive: true,
        })
          .select("organizationId")
          .lean();
        if (!membership)
          return res
            .status(403)
            .json({ error: "Organization membership required" });
        organizationId = String(membership.organizationId);
      }
    }
    req.user = {
      id: String(user._id),
      organizationId: organizationId,
      role: user.role,
      assignedEventIds: user.assignedEventIds.map(String),
    };
    if (organizationId && user.role !== "SUPER_ADMIN") {
      const organization = await Organization.findById(organizationId).select("status").lean();
      if (!organization || organization.status !== "ACTIVE")
        return res.status(403).json({ error: "This organization is not active" });
    }
    return next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired session" });
  }
}

export function allowRoles(...roles: SessionUser["role"][]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role))
      return res.status(403).json({ error: "Insufficient permissions" });
    return next();
  };
}

export function requireOrganization(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  if (!req.user?.organizationId)
    return res.status(403).json({ error: "Organization membership required" });
  return next();
}
