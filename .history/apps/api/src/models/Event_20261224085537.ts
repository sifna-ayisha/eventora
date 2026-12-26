import mongoose from "mongoose";
const { Schema, model, models } = mongoose;

const ticketCategorySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    price: { type: Number, min: 0, default: 0 },
    capacity: { type: Number, min: 1 },
    sold: { type: Number, min: 0, default: 0 },
  },
  { _id: true },
);

const registrationFieldSchema = new Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    type: {
      type: String,
      enum: ["TEXT", "EMAIL", "PHONE", "SELECT", "CHECKBOX"],
      default: "TEXT",
    },
    required: { type: Boolean, default: false },
    options: [{ type: String }],
  },
  { _id: false },
);

const eventSchema = new Schema(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      immutable: true,
      index: true,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 90,
    },
    description: { type: String, default: "", maxlength: 8000 },
    category: { type: String, default: "General", maxlength: 80 },
    bannerUrl: { type: String, default: "" },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    registrationOpensAt: { type: Date },
    registrationClosesAt: { type: Date },
    timeZone: { type: String, default: "UTC" },
    venue: { type: String, default: "", maxlength: 240 },
    locationUrl: { type: String, default: "" },
    capacity: { type: Number, min: 1 },
    registrationCount: { type: Number, min: 0, default: 0 },
    ticketCategories: { type: [ticketCategorySchema], default: [] },
    registrationFields: { type: [registrationFieldSchema], default: [] },
    status: {
      type: String,
      enum: ["DRAFT", "PUBLISHED", "CANCELLED", "COMPLETED"],
      default: "DRAFT",
      index: true,
    },
    visibility: {
      type: String,
      enum: ["PUBLIC", "PRIVATE"],
      default: "PUBLIC",
      index: true,
    },
    registrationsEnabled: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false },
);

eventSchema.index({ slug: 1 }, { unique: true });
eventSchema.index({ organizationId: 1, slug: 1 });
eventSchema.index({ organizationId: 1, startsAt: 1, status: 1 });
eventSchema.index({ status: 1, visibility: 1, startsAt: 1 });

export const Event = models.Event || model("Event", eventSchema);
