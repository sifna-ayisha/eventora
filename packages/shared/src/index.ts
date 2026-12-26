import { z } from "zod";

export const UserRoleSchema = z.enum([
  "SUPER_ADMIN",
  "ORGANIZATION_ADMIN",
  "EVENT_MANAGER",
  "VOLUNTEER",
  "CUSTOMER",
]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const SubscriptionPlanSchema = z.enum([
  "FREE",
  "STARTER",
  "PROFESSIONAL",
  "ENTERPRISE",
]);
export type SubscriptionPlan = z.infer<typeof SubscriptionPlanSchema>;

export const EventStatusSchema = z.enum([
  "DRAFT",
  "PUBLISHED",
  "CANCELLED",
  "COMPLETED",
  "ARCHIVED",
]);
export type EventStatus = z.infer<typeof EventStatusSchema>;

export const CreateEventSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(90)
      .optional(),
    description: z.string().trim().max(8000).default(""),
    shortDescription: z.string().trim().max(280).default(""),
    category: z.string().trim().max(80).default("General"),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    eventType: z.enum(["PHYSICAL", "VIRTUAL", "HYBRID"]).default("PHYSICAL"),
    timeZone: z.string().default("UTC"),
    venue: z.string().trim().max(240).default(""),
    address: z.string().trim().max(300).default(""),
    city: z.string().trim().max(120).default(""),
    meetingUrl: z.string().trim().max(500).default(""),
    bannerUrl: z.string().max(500).default(""),
    thumbnailUrl: z.string().max(500).default(""),
    capacity: z.number().int().positive().max(1_000_000).optional(),
    maxTicketsPerUser: z.number().int().positive().max(100).default(5),
    approvalRequired: z.boolean().default(false),
    terms: z.string().trim().max(5000).default(""),
    cancellationPolicy: z.string().trim().max(2000).default(""),
    registrationOpensAt: z.coerce.date().optional(),
    registrationClosesAt: z.coerce.date().optional(),
    registrationsEnabled: z.boolean().default(true),
    ticketCategories: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(80),
          price: z.number().min(0).default(0),
          capacity: z.number().int().positive().optional(),
          salesStartAt: z.coerce.date().optional(),
          salesEndAt: z.coerce.date().optional(),
        }),
      )
      .max(30)
      .default([]),
    registrationFields: z
      .array(
        z.object({
          key: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/),
          label: z.string().trim().min(1).max(100),
          type: z
            .enum(["TEXT", "EMAIL", "PHONE", "SELECT", "CHECKBOX"])
            .default("TEXT"),
          required: z.boolean().default(false),
          options: z
            .array(z.string().trim().min(1).max(100))
            .max(30)
            .default([]),
        }),
      )
      .max(30)
      .default([]),
    status: EventStatusSchema.default("DRAFT"),
    visibility: z.enum(["PUBLIC", "PRIVATE"]).default("PUBLIC"),
  })
  .refine((event) => event.endsAt > event.startsAt, {
    message: "End date must be after start date",
    path: ["endsAt"],
  })
  .refine((event) => !event.capacity || event.ticketCategories.every((ticket) => !ticket.capacity || ticket.capacity <= event.capacity!), {
    message: "Ticket capacity cannot exceed event capacity",
    path: ["ticketCategories"],
  })
  .refine(
    (event) =>
      !event.registrationClosesAt ||
      event.registrationClosesAt <= event.startsAt,
    {
      message: "Registration deadline must be before the event starts",
      path: ["registrationClosesAt"],
    },
  )
  .refine(
    (event) =>
      !event.registrationOpensAt ||
      !event.registrationClosesAt ||
      event.registrationOpensAt < event.registrationClosesAt,
    {
      message: "Registration must open before it closes",
      path: ["registrationOpensAt"],
    },
  );
export type CreateEventInput = z.infer<typeof CreateEventSchema>;

export const CustomerSignupSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
});
export const CustomerLoginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});
export const EventRegistrationSchema = z.object({
  ticketCategoryId: z
    .string()
    .regex(/^[a-f\d]{24}$/i)
    .optional(),
  answers: z.record(z.string(), z.unknown()).default({}),
});
export type EventRegistrationInput = z.infer<typeof EventRegistrationSchema>;

export const TicketVerificationSchema = z.object({
  token: z.string().min(32).max(256),
});
