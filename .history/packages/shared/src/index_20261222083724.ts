import { z } from "zod";

export const UserRoleSchema = z.enum(["SUPER_ADMIN", "ORGANIZATION_ADMIN", "EVENT_MANAGER", "VOLUNTEER", "CUSTOMER"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const SubscriptionPlanSchema = z.enum(["FREE", "STARTER", "PROFESSIONAL", "ENTERPRISE"]);
export type SubscriptionPlan = z.infer<typeof SubscriptionPlanSchema>;

export const EventStatusSchema = z.enum(["DRAFT", "PUBLISHED", "CANCELLED", "COMPLETED"]);
export type EventStatus = z.infer<typeof EventStatusSchema>;

export const CreateEventSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(90).optional(),
  description: z.string().trim().max(8000).default(""),
  category: z.string().trim().max(80).default("General"),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  timeZone: z.string().default("UTC"),
  venue: z.string().trim().max(240).default(""),
  capacity: z.number().int().positive().max(1_000_000).optional(),
  status: EventStatusSchema.default("DRAFT"),
  visibility: z.enum(["PUBLIC", "PRIVATE"]).default("PUBLIC"),
}).refine((event) => event.endsAt > event.startsAt, { message: "End date must be after start date", path: ["endsAt"] });
export type CreateEventInput = z.infer<typeof CreateEventSchema>;
