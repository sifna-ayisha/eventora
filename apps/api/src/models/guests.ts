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

export const GUEST_CATEGORIES = [
  "VIP",
  "GENERAL",
  "FAMILY",
  "CORPORATE",
  "SPONSOR",
  "SPEAKER",
  "STAFF",
  "COMPLIMENTARY",
] as const;

export const GUEST_PAYMENT_STATUSES = [
  "FREE",
  "UNPAID",
  "PARTIALLY_PAID",
  "PAID",
  "REFUNDED",
  "COMPLIMENTARY",
] as const;

const guestChargeSchema = new Schema(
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
      default: null,
    },
    invoiceNumber: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    phone: { type: String, default: "", trim: true, maxlength: 40 },
    email: { type: String, default: "", trim: true, lowercase: true, maxlength: 254 },
    category: {
      type: String,
      enum: GUEST_CATEGORIES,
      default: "GENERAL",
      index: true,
    },
    accompanyingPersons: { type: Number, min: 0, max: 100, default: 0 },
    ticketType: { type: String, default: "", trim: true, maxlength: 100 },
    checkInStatus: {
      type: String,
      enum: ["NOT_CHECKED_IN", "CHECKED_IN"],
      default: "NOT_CHECKED_IN",
    },
    specialRequirements: { type: String, default: "", maxlength: 500 },
    notes: { type: String, default: "", maxlength: 1000 },
    registrationFeePaise: { type: Number, min: 0, default: 0 },
    additionalPersonChargesPaise: { type: Number, min: 0, default: 0 },
    foodChargesPaise: { type: Number, min: 0, default: 0 },
    accommodationChargesPaise: { type: Number, min: 0, default: 0 },
    transportChargesPaise: { type: Number, min: 0, default: 0 },
    specialServiceChargesPaise: { type: Number, min: 0, default: 0 },
    customChargesPaise: { type: Number, min: 0, default: 0 },
    discountPaise: { type: Number, min: 0, default: 0 },
    totalDuePaise: { type: Number, min: 0, default: 0 },
    amountPaidPaise: { type: Number, min: 0, default: 0 },
    balanceDuePaise: { type: Number, min: 0, default: 0 },
    paymentStatus: {
      type: String,
      enum: GUEST_PAYMENT_STATUSES,
      default: "FREE",
      index: true,
    },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  tenantOptions,
);

guestChargeSchema.index({ organizationId: 1, eventId: 1, invoiceNumber: 1 }, { unique: true });
guestChargeSchema.index({ organizationId: 1, eventId: 1, isActive: 1 });

const guestPaymentSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    guestChargeId: {
      type: Schema.Types.ObjectId,
      ref: "GuestCharge",
      required: true,
      index: true,
    },
    receiptNumber: { type: String, required: true, trim: true, uppercase: true },
    amountPaise: { type: Number, required: true, min: 1 },
    method: {
      type: String,
      enum: ["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"],
      default: "UPI",
    },
    reference: { type: String, default: "", trim: true, maxlength: 120 },
    notes: { type: String, default: "", maxlength: 500 },
    paidAt: { type: Date, default: Date.now },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

guestPaymentSchema.index({ organizationId: 1, guestChargeId: 1, createdAt: -1 });

export const GuestCharge =
  models.GuestCharge || model("GuestCharge", guestChargeSchema);
export const GuestPayment =
  models.GuestPayment || model("GuestPayment", guestPaymentSchema);
