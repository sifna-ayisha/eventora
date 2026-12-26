import type { FilterQuery } from "mongoose";
import type { SessionUser } from "../middleware/auth.js";

/** Build organization scope from the verified database-backed session, never request input. */
export function tenantFilter<T extends { organizationId: unknown }>(user: SessionUser): FilterQuery<T> {
  if (!user.organizationId || user.role === "SUPER_ADMIN") throw new Error("A tenant-bound session is required for this operation");
  return { organizationId: user.organizationId } as FilterQuery<T>;
}
