import mongoose from "mongoose";
const { Schema, model, models } = mongoose;

const tenantOptions = { timestamps: true, versionKey: false } as const;
const tenantRef = {
  type: Schema.Types.ObjectId,
  ref: "Organization",
  required: true,
  immutable: true,
  index: true,
};

const registrationSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    registrationCode: { type: String, required: true, immutable: true },
    ticketCategoryId: { type: Schema.Types.ObjectId },
    answers: { type: Map, of: Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: ["CONFIRMED", "CANCELLED", "WAITLISTED", "REFUNDED"],
      default: "CONFIRMED",
      index: true,
    },
    checkedInAt: { type: Date, default: null },
  },
  tenantOptions,
);
registrationSchema.index(
  { organizationId: 1, eventId: 1, customerId: 1 },
  { unique: true },
);
registrationSchema.index(
  { organizationId: 1, registrationCode: 1 },
  { unique: true },
);

const ticketSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    registrationId: {
      type: Schema.Types.ObjectId,
      ref: "EventRegistration",
      required: true,
      unique: true,
    },
    ticketNumber: { type: String, required: true, trim: true, uppercase: true },
    verificationTokenHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
    verificationTokenEncrypted: { type: String, required: true, select: false },
    categoryName: { type: String, required: true },
    status: {
      type: String,
      enum: ["VALID", "REVOKED", "USED"],
      default: "VALID",
      index: true,
    },
    issuedAt: { type: Date, default: Date.now },
  },
  tenantOptions,
);
ticketSchema.index({ ticketNumber: 1 }, { unique: true, sparse: true });
ticketSchema.index({ organizationId: 1, eventId: 1, status: 1 });

const speakerSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    role: {
      type: String,
      enum: [
        "SPEAKER",
        "PERFORMER",
        "ARTIST",
        "TRAINER",
        "PANELIST",
        "HOST",
        "MODERATOR",
        "CHIEF_GUEST",
        "DJ",
        "SINGER",
        "DANCER",
        "JUDGE",
        "OTHER",
      ],
      default: "SPEAKER",
    },
    designation: { type: String, maxlength: 120, default: "" },
    organization: { type: String, maxlength: 120, default: "" },
    topics: [{ type: String, trim: true, maxlength: 80 }],
    biography: { type: String, maxlength: 4000, default: "" },
    email: { type: String, trim: true, lowercase: true, maxlength: 254, default: "" },
    phone: { type: String, trim: true, maxlength: 40, default: "" },
    photoUrl: { type: String, default: "" },
    socialLinks: {
      linkedin: { type: String, maxlength: 500, default: "" },
      twitter: { type: String, maxlength: 500, default: "" },
      website: { type: String, maxlength: 500, default: "" },
    },
    isPublished: { type: Boolean, default: true },
    sessionTitle: { type: String, maxlength: 160, default: "" },
    sessionDescription: { type: String, maxlength: 4000, default: "" },
    sessionStartsAt: Date,
    sessionEndsAt: Date,
    venue: { type: String, maxlength: 160, default: "" },
  },
  tenantOptions,
);

const taskSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: { type: Schema.Types.ObjectId, ref: "Event", index: true },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    category: { type: String, maxlength: 80, default: "Other" },
    description: { type: String, maxlength: 4000, default: "" },
    assignedTo: { type: Schema.Types.ObjectId, ref: "User", index: true },
    assignedName: { type: String, maxlength: 120, default: "" },
    priority: {
      type: String,
      enum: ["LOW", "MEDIUM", "HIGH", "URGENT"],
      default: "MEDIUM",
    },
    status: {
      type: String,
      enum: ["TODO", "IN_PROGRESS", "IN_REVIEW", "COMPLETED", "BLOCKED", "CANCELLED"],
      default: "TODO",
      index: true,
    },
    startDate: { type: Date },
    dueAt: { type: Date, index: true },
    estimatedBudgetPaise: { type: Number, min: 0, default: 0 },
    progress: { type: Number, min: 0, max: 100, default: 0 },
    notes: { type: String, maxlength: 2000, default: "" },
    attachmentKeys: [{ type: String }],
  },
  tenantOptions,
);

const expenseSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: { type: Schema.Types.ObjectId, ref: "Event", index: true },
    category: { type: String, required: true, maxlength: 80 },
    description: { type: String, maxlength: 500, default: "" },
    amountMinor: { type: Number, required: true, min: 0 },
    currency: {
      type: String,
      required: true,
      uppercase: true,
      minlength: 3,
      maxlength: 3,
      default: "USD",
    },
    paidAt: Date,
    status: {
      type: String,
      enum: ["PENDING", "PAID", "REIMBURSED", "VOID"],
      default: "PENDING",
      index: true,
    },
    receiptKey: { type: String, default: "" },
  },
  tenantOptions,
);

const reminderSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: { type: Schema.Types.ObjectId, ref: "Event", index: true },
    title: { type: String, required: true, maxlength: 180 },
    dueAt: { type: Date, required: true, index: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: "User" },
    status: {
      type: String,
      enum: ["SCHEDULED", "SENT", "CANCELLED", "FAILED"],
      default: "SCHEDULED",
      index: true,
    },
    jobId: { type: String, default: "" },
  },
  tenantOptions,
);

const programSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    title: { type: String, required: true, maxlength: 180 },
    category: { type: String, maxlength: 80, default: "OTHER", index: true },
    topic: { type: String, maxlength: 160, default: "" },
    description: { type: String, maxlength: 2000, default: "" },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    speakerIds: [{ type: Schema.Types.ObjectId, ref: "Speaker" }],
    venue: { type: String, maxlength: 160, default: "" },
    stage: { type: String, maxlength: 120, default: "" },
    responsibleStaff: { type: String, maxlength: 160, default: "" },
    capacity: { type: Number, min: 1 },
    status: {
      type: String,
      enum: ["PLANNED", "ONGOING", "COMPLETED", "CANCELLED"],
      default: "PLANNED",
      index: true,
    },
    internalNotes: { type: String, maxlength: 2000, default: "" },
    isPublic: { type: Boolean, default: true, index: true },
    allowOverlap: { type: Boolean, default: false },
    order: { type: Number, min: 0, default: 0 },
  },
  tenantOptions,
);
programSchema.index({ organizationId: 1, eventId: 1, startsAt: 1, order: 1 });

const notificationSchema = new Schema(
  {
    organizationId: tenantRef,
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    eventId: { type: Schema.Types.ObjectId, ref: "Event" },
    type: { type: String, required: true, maxlength: 80 },
    channel: {
      type: String,
      enum: ["EMAIL", "IN_APP", "WHATSAPP", "SMS"],
      required: true,
    },
    status: {
      type: String,
      enum: ["QUEUED", "SENT", "DELIVERED", "FAILED", "CANCELLED"],
      default: "QUEUED",
      index: true,
    },
    dedupeKey: { type: String, required: true },
    scheduledAt: { type: Date, required: true, index: true },
    sentAt: Date,
    providerMessageId: { type: String, default: "" },
    failureCode: { type: String, default: "" },
    attempts: { type: Number, min: 0, default: 0 },
  },
  tenantOptions,
);
notificationSchema.index({ organizationId: 1, dedupeKey: 1 }, { unique: true });

const checkInSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    registrationId: {
      type: Schema.Types.ObjectId,
      ref: "EventRegistration",
      required: true,
    },
    ticketId: { type: Schema.Types.ObjectId, ref: "Ticket", required: true },
    scannedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    checkedInAt: { type: Date, required: true, default: Date.now },
  },
  tenantOptions,
);
checkInSchema.index({ organizationId: 1, registrationId: 1 }, { unique: true });
checkInSchema.index({ organizationId: 1, eventId: 1, checkedInAt: 1 });

const feedbackSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    eventRating: { type: Number, required: true, min: 1, max: 5 },
    speakerRatings: { type: Map, of: Number, default: {} },
    comment: { type: String, maxlength: 3000, default: "" },
  },
  tenantOptions,
);
feedbackSchema.index(
  { organizationId: 1, eventId: 1, customerId: 1 },
  { unique: true },
);

const certificateSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    verificationId: { type: String, required: true, unique: true },
    fileKey: { type: String, required: true },
    issuedAt: { type: Date, default: Date.now },
  },
  tenantOptions,
);
certificateSchema.index(
  { organizationId: 1, eventId: 1, customerId: 1 },
  { unique: true },
);

const auditLogSchema = new Schema(
  {
    organizationId: { ...tenantRef, required: false },
    actorId: { type: Schema.Types.ObjectId, ref: "User" },
    action: { type: String, required: true, maxlength: 120 },
    resourceType: { type: String, required: true, maxlength: 80 },
    resourceId: { type: Schema.Types.ObjectId },
    metadata: { type: Schema.Types.Mixed, default: {} },
    ipAddress: { type: String, maxlength: 64, default: "" },
  },
  tenantOptions,
);
auditLogSchema.index({ organizationId: 1, createdAt: -1 });

const subscriptionPlanSchema = new Schema(
  {
    code: {
      type: String,
      enum: ["FREE", "STARTER", "PROFESSIONAL", "ENTERPRISE"],
      required: true,
      unique: true,
    },
    name: { type: String, required: true },
    limits: {
      maxEvents: Number,
      maxTeamMembers: Number,
      maxRegistrationsPerMonth: Number,
    },
    features: [{ type: String }],
    active: { type: Boolean, default: true },
  },
  tenantOptions,
);

const subscriptionSchema = new Schema(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      immutable: true,
    },
    planCode: {
      type: String,
      enum: ["FREE", "STARTER", "PROFESSIONAL", "ENTERPRISE"],
      required: true,
    },
    status: {
      type: String,
      enum: ["TRIALING", "ACTIVE", "PAST_DUE", "CANCELLED"],
      default: "ACTIVE",
    },
    provider: { type: String, default: "" },
    providerSubscriptionId: { type: String, default: "" },
    currentPeriodStartsAt: Date,
    currentPeriodEndsAt: Date,
  },
  tenantOptions,
);
subscriptionSchema.index({ organizationId: 1 }, { unique: true });

const eventTeamMemberSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: { type: Schema.Types.ObjectId, ref: "Event", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    role: {
      type: String,
      enum: ["EVENT_MANAGER", "COORDINATOR", "VOLUNTEER", "CHECK_IN_STAFF", "FINANCE_MANAGER"],
      default: "COORDINATOR",
    },
    responsibilities: { type: String, maxlength: 500, default: "" },
    isActive: { type: Boolean, default: true },
  },
  tenantOptions,
);
eventTeamMemberSchema.index({ organizationId: 1, eventId: 1, email: 1 }, { unique: true });

const eventVenueSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: { type: Schema.Types.ObjectId, ref: "Event", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    address: { type: String, maxlength: 300, default: "" },
    capacity: { type: Number, min: 0, default: 0 },
    contactInfo: { type: String, maxlength: 200, default: "" },
    rooms: [{ type: String, maxlength: 100 }],
  },
  tenantOptions,
);

const eventResourceSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: { type: Schema.Types.ObjectId, ref: "Event", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    category: {
      type: String,
      enum: ["EQUIPMENT", "PROJECTOR", "MICROPHONE", "FURNITURE", "LIGHTING", "OTHER"],
      default: "EQUIPMENT",
    },
    quantity: { type: Number, min: 1, default: 1 },
    notes: { type: String, maxlength: 500, default: "" },
  },
  tenantOptions,
);

const resourceAssignmentSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: { type: Schema.Types.ObjectId, ref: "Event", required: true, index: true },
    resourceId: { type: Schema.Types.ObjectId, ref: "EventResource", required: true, index: true },
    sessionId: { type: Schema.Types.ObjectId, ref: "Program", required: true, index: true },
    quantity: { type: Number, min: 1, default: 1 },
    notes: { type: String, maxlength: 300, default: "" },
  },
  tenantOptions,
);

function getModel(name: string, schema: mongoose.Schema) {
  return models[name] || model(name, schema);
}

export const EventRegistration = getModel(
  "EventRegistration",
  registrationSchema,
);
export const Ticket = getModel("Ticket", ticketSchema);
export const Speaker = getModel("Speaker", speakerSchema);
export const Task = getModel("Task", taskSchema);
export const Expense = getModel("Expense", expenseSchema);
export const Reminder = getModel("Reminder", reminderSchema);
export const Program = getModel("Program", programSchema);
export const Notification = getModel("Notification", notificationSchema);
export const CheckIn = getModel("CheckIn", checkInSchema);
export const Feedback = getModel("Feedback", feedbackSchema);
export const Certificate = getModel("Certificate", certificateSchema);
export const AuditLog = getModel("AuditLog", auditLogSchema);
export const SubscriptionPlan = getModel(
  "SubscriptionPlan",
  subscriptionPlanSchema,
);
export const Subscription = getModel("Subscription", subscriptionSchema);
export const EventTeamMember = getModel("EventTeamMember", eventTeamMemberSchema);
export const EventVenue = getModel("EventVenue", eventVenueSchema);
export const EventResource = getModel("EventResource", eventResourceSchema);
export const ResourceAssignment = getModel("ResourceAssignment", resourceAssignmentSchema);

export type TenantId = mongoose.Types.ObjectId;
