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

export const MENU_CATEGORIES = [
  "WELCOME_DRINKS",
  "BREAKFAST",
  "LUNCH",
  "SNACKS",
  "DINNER",
  "DESSERTS",
  "BEVERAGES",
  "SPECIAL_MENU",
] as const;

export const DIETARY_TYPES = ["VEG", "NON_VEG", "VEGAN", "JAIN"] as const;

const eventMenuSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, default: "", maxlength: 1000 },
    category: {
      type: String,
      enum: MENU_CATEGORIES,
      required: true,
      index: true,
    },
    dietaryType: {
      type: String,
      enum: DIETARY_TYPES,
      default: "VEG",
    },
    quantity: { type: Number, required: true, min: 0, default: 1 },
    costPerPlatePaise: { type: Number, required: true, min: 0, default: 0 },
    totalCostPaise: { type: Number, required: true, min: 0, default: 0 },
    supplierName: { type: String, default: "", trim: true, maxlength: 160 },
    servingTime: { type: String, default: "", trim: true, maxlength: 80 },
    dietaryNotes: { type: String, default: "", maxlength: 500 },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  tenantOptions,
);

eventMenuSchema.index({ organizationId: 1, eventId: 1, category: 1, isActive: 1 });

const cateringOrderSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    catererName: { type: String, required: true, trim: true, maxlength: 160 },
    contactPerson: { type: String, default: "", trim: true, maxlength: 120 },
    phone: { type: String, default: "", trim: true, maxlength: 40 },
    email: { type: String, default: "", trim: true, lowercase: true, maxlength: 254 },
    address: { type: String, default: "", trim: true, maxlength: 300 },
    guestCount: { type: Number, required: true, min: 0, default: 0 },
    confirmedPlates: { type: Number, required: true, min: 0, default: 0 },
    additionalPlates: { type: Number, min: 0, default: 0 },
    actualPlatesServed: { type: Number, min: 0, default: 0 },
    wastageQuantity: { type: Number, min: 0, default: 0 },
    wastageNotes: { type: String, default: "", maxlength: 500 },
    costPerPlatePaise: { type: Number, required: true, min: 0, default: 0 },
    totalPlates: { type: Number, required: true, min: 0, default: 0 },
    totalCostPaise: { type: Number, required: true, min: 0, default: 0 },
    estimatedBudgetPaise: { type: Number, min: 0, default: 0 },
    finalAgreedAmountPaise: { type: Number, min: 0, default: 0 },
    advancePaidPaise: { type: Number, min: 0, default: 0 },
    remainingPaise: { type: Number, min: 0, default: 0 },
    orderStatus: {
      type: String,
      enum: ["DRAFT", "CONFIRMED", "COMPLETED", "CANCELLED"],
      default: "CONFIRMED",
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ["UNPAID", "PARTIALLY_PAID", "PAID"],
      default: "UNPAID",
      index: true,
    },
    notes: { type: String, default: "", maxlength: 1000 },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  tenantOptions,
);

cateringOrderSchema.index({ organizationId: 1, eventId: 1, isActive: 1 });

const mealScheduleSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    catererOrderId: {
      type: Schema.Types.ObjectId,
      ref: "CateringOrder",
      default: null,
    },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    category: { type: String, default: "LUNCH", trim: true, maxlength: 80 },
    date: { type: Date, required: true },
    startTime: { type: String, default: "", maxlength: 20 },
    endTime: { type: String, default: "", maxlength: 20 },
    servingLocation: { type: String, default: "", maxlength: 160 },
    expectedPlates: { type: Number, min: 0, default: 0 },
    actualPlatesServed: { type: Number, min: 0, default: 0 },
    serviceType: {
      type: String,
      enum: ["BUFFET", "PLATED", "PACKED", "FOOD_COUNTER", "OTHER"],
      default: "BUFFET",
    },
    status: {
      type: String,
      enum: ["PLANNED", "CONFIRMED", "SERVING", "COMPLETED", "CANCELLED"],
      default: "PLANNED",
      index: true,
    },
    notes: { type: String, default: "", maxlength: 1000 },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  tenantOptions,
);
mealScheduleSchema.index({ organizationId: 1, eventId: 1, date: 1, isActive: 1 });

export const EventMenu = models.EventMenu || model("EventMenu", eventMenuSchema);
export const CateringOrder =
  models.CateringOrder || model("CateringOrder", cateringOrderSchema);
export const MealSchedule =
  models.MealSchedule || model("MealSchedule", mealScheduleSchema);
