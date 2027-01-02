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

const speakerFeeSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    speakerId: {
      type: Schema.Types.ObjectId,
      ref: "Speaker",
      required: true,
      index: true,
    },
    professionalFeePaise: { type: Number, min: 0, default: 0 },
    travelAllowancePaise: { type: Number, min: 0, default: 0 },
    accommodationPaise: { type: Number, min: 0, default: 0 },
    otherExpensesPaise: { type: Number, min: 0, default: 0 },
    totalAgreedPaise: { type: Number, min: 0, default: 0 },
    totalPaidPaise: { type: Number, min: 0, default: 0 },
    remainingPaise: { type: Number, min: 0, default: 0 },
    paymentStatus: {
      type: String,
      enum: ["UNPAID", "PARTIALLY_PAID", "PAID"],
      default: "UNPAID",
      index: true,
    },
    notes: { type: String, default: "", maxlength: 1000 },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  tenantOptions,
);
speakerFeeSchema.index(
  { organizationId: 1, eventId: 1, speakerId: 1 },
  { unique: true },
);

const speakerPaymentSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    speakerId: {
      type: Schema.Types.ObjectId,
      ref: "Speaker",
      required: true,
      index: true,
    },
    speakerFeeId: {
      type: Schema.Types.ObjectId,
      ref: "SpeakerFee",
      required: true,
      index: true,
    },
    receiptNumber: { type: String, required: true, trim: true, uppercase: true },
    idempotencyKey: { type: String, required: true, unique: true, index: true },
    amountPaise: { type: Number, required: true, min: 1 },
    method: {
      type: String,
      enum: ["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"],
      default: "BANK_TRANSFER",
    },
    reference: { type: String, default: "", trim: true, maxlength: 120 },
    notes: { type: String, default: "", maxlength: 500 },
    paidAt: { type: Date, default: Date.now },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

const financeLedgerEntrySchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ["INCOME", "EXPENSE"],
      required: true,
      index: true,
    },
    category: { type: String, required: true, maxlength: 80, index: true },
    sourceType: {
      type: String,
      enum: [
        "GUEST_PAYMENT",
        "TICKET_SALE",
        "SPONSORSHIP",
        "SPEAKER_PAYMENT",
        "CATERING_PAYMENT",
        "VENDOR_PAYMENT",
        "STAFF_PAYMENT",
        "OTHER_EXPENSE",
      ],
      required: true,
    },
    sourceId: { type: String, required: true },
    idempotencyKey: { type: String, required: true, unique: true, index: true },
    amountPaise: { type: Number, required: true, min: 1 },
    description: { type: String, required: true, maxlength: 300 },
    reference: { type: String, default: "", maxlength: 120 },
    occurredAt: { type: Date, default: Date.now, index: true },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);
financeLedgerEntrySchema.index({ organizationId: 1, eventId: 1, occurredAt: -1 });

export const SpeakerFee =
  models.SpeakerFee || model("SpeakerFee", speakerFeeSchema);
export const SpeakerPayment =
  models.SpeakerPayment || model("SpeakerPayment", speakerPaymentSchema);
export const FinanceLedgerEntry =
  models.FinanceLedgerEntry ||
  model("FinanceLedgerEntry", financeLedgerEntrySchema);
