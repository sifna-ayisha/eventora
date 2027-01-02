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

const organizerPaymentAccountSchema = new Schema(
  {
    organizationId: { ...tenantRef, unique: true },
    businessName: { type: String, required: true, trim: true, maxlength: 160 },
    businessEmail: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, required: true, trim: true, maxlength: 40 },
    businessType: { type: String, default: "INDIVIDUAL", maxlength: 80 },
    panLast4: { type: String, default: "", maxlength: 4 },
    bankAccountLast4: { type: String, default: "", maxlength: 4 },
    ifscCode: { type: String, default: "", uppercase: true, maxlength: 20 },
    kycDocuments: [{ type: String }],
    gateway: { type: String, enum: ["CASHFREE", "RAZORPAY"], default: "CASHFREE" },
    gatewayVendorId: { type: String, default: "", index: true },
    status: {
      type: String,
      enum: ["NOT_STARTED", "PENDING", "VERIFIED", "REJECTED", "SUSPENDED"],
      default: "NOT_STARTED",
      index: true,
    },
    rejectionReason: { type: String, default: "", maxlength: 500 },
    verifiedAt: Date,
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  tenantOptions,
);

const platformCommissionSchema = new Schema(
  {
    scope: {
      type: String,
      enum: ["DEFAULT", "ORGANIZATION", "EVENT"],
      required: true,
      index: true,
    },
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", default: null, index: true },
    eventId: { type: Schema.Types.ObjectId, ref: "Event", default: null, index: true },
    percentageBps: { type: Number, required: true, min: 0, max: 10000, default: 1000 }, // 1000 bps = 10%
    fixedFeePaise: { type: Number, min: 0, default: 0 },
    minCommissionPaise: { type: Number, min: 0, default: 0 },
    maxCommissionPaise: { type: Number, min: 0, default: null },
    isActive: { type: Boolean, default: true, index: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  tenantOptions,
);
platformCommissionSchema.index({ scope: 1, organizationId: 1, eventId: 1, isActive: 1 });

const paymentOrderSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: { type: Schema.Types.ObjectId, ref: "Event", required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    ticketCategoryId: { type: Schema.Types.ObjectId, required: true },
    ticketCategoryName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1, max: 100 },
    unitPricePaise: { type: Number, required: true, min: 0 },
    grossAmountPaise: { type: Number, required: true, min: 0 },
    commissionPaise: { type: Number, required: true, min: 0 },
    gatewayFeePaise: { type: Number, min: 0, default: 0 },
    taxPaise: { type: Number, min: 0, default: 0 },
    organizerPayablePaise: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "INR", uppercase: true, maxlength: 3 },
    gateway: { type: String, enum: ["CASHFREE", "RAZORPAY"], default: "CASHFREE" },
    gatewayOrderId: { type: String, required: true, unique: true, index: true },
    paymentSessionId: { type: String, default: "" },
    idempotencyKey: { type: String, required: true, unique: true, index: true },
    status: {
      type: String,
      enum: ["CREATED", "PENDING", "PAID", "FAILED", "CANCELLED", "REFUNDED"],
      default: "CREATED",
      index: true,
    },
    termsAcceptedAt: { type: Date, required: true },
    paidAt: Date,
  },
  tenantOptions,
);
paymentOrderSchema.index({ organizationId: 1, eventId: 1, createdAt: -1 });

const paymentTransactionSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: { type: Schema.Types.ObjectId, ref: "Event", required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: "PaymentOrder", required: true, index: true },
    gateway: { type: String, enum: ["CASHFREE", "RAZORPAY"], required: true },
    gatewayPaymentId: { type: String, required: true, unique: true, index: true },
    amountPaise: { type: Number, required: true, min: 0 },
    gatewayFeePaise: { type: Number, min: 0, default: 0 },
    method: { type: String, default: "" },
    status: {
      type: String,
      enum: ["SUCCESS", "FAILED", "PENDING", "REFUNDED"],
      required: true,
      index: true,
    },
    rawSummary: { type: Schema.Types.Mixed, default: {} },
    verifiedAt: { type: Date, default: Date.now },
  },
  tenantOptions,
);

const organizerEarningSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: { type: Schema.Types.ObjectId, ref: "Event", required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: "PaymentOrder", required: true, unique: true },
    grossAmountPaise: { type: Number, required: true, min: 0 },
    commissionPaise: { type: Number, required: true, min: 0 },
    gatewayFeePaise: { type: Number, min: 0, default: 0 },
    taxPaise: { type: Number, min: 0, default: 0 },
    refundDeductionPaise: { type: Number, min: 0, default: 0 },
    organizerPayablePaise: { type: Number, required: true, min: 0 },
    settlementStatus: {
      type: String,
      enum: ["PENDING", "PROCESSING", "COMPLETED", "FAILED", "ON_HOLD"],
      default: "PENDING",
      index: true,
    },
    settlementId: { type: Schema.Types.ObjectId, ref: "Settlement", default: null },
  },
  tenantOptions,
);

const settlementSchema = new Schema(
  {
    organizationId: tenantRef,
    gateway: { type: String, enum: ["CASHFREE", "RAZORPAY"], default: "CASHFREE" },
    gatewaySettlementId: { type: String, default: "", index: true },
    amountPaise: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["PENDING", "PROCESSING", "COMPLETED", "FAILED"],
      default: "PENDING",
      index: true,
    },
    failureReason: { type: String, default: "" },
    settledAt: Date,
  },
  tenantOptions,
);

const refundSchema = new Schema(
  {
    organizationId: tenantRef,
    eventId: { type: Schema.Types.ObjectId, ref: "Event", required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: "PaymentOrder", required: true, index: true },
    requestedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    amountPaise: { type: Number, required: true, min: 0 },
    commissionReversalPaise: { type: Number, min: 0, default: 0 },
    reason: { type: String, required: true, maxlength: 500 },
    gatewayRefundId: { type: String, default: "", index: true },
    status: {
      type: String,
      enum: ["REQUESTED", "APPROVED", "REJECTED", "PROCESSING", "COMPLETED", "FAILED"],
      default: "REQUESTED",
      index: true,
    },
    processedAt: Date,
  },
  tenantOptions,
);

const webhookEventSchema = new Schema(
  {
    gateway: { type: String, enum: ["CASHFREE", "RAZORPAY"], required: true },
    eventId: { type: String, required: true, unique: true, index: true },
    eventType: { type: String, required: true },
    signatureVerified: { type: Boolean, required: true },
    processed: { type: Boolean, default: false, index: true },
    processingError: { type: String, default: "" },
    receivedAt: { type: Date, default: Date.now },
    processedAt: Date,
  },
  tenantOptions,
);

const financialAuditLogSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", default: null, index: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    action: { type: String, required: true, maxlength: 120 },
    resourceType: { type: String, required: true, maxlength: 80 },
    resourceId: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);
financialAuditLogSchema.index({ organizationId: 1, createdAt: -1 });

export const OrganizerPaymentAccount =
  models.OrganizerPaymentAccount ||
  model("OrganizerPaymentAccount", organizerPaymentAccountSchema);
export const PlatformCommission =
  models.PlatformCommission ||
  model("PlatformCommission", platformCommissionSchema);
export const PaymentOrder =
  models.PaymentOrder || model("PaymentOrder", paymentOrderSchema);
export const PaymentTransaction =
  models.PaymentTransaction ||
  model("PaymentTransaction", paymentTransactionSchema);
export const OrganizerEarning =
  models.OrganizerEarning || model("OrganizerEarning", organizerEarningSchema);
export const Settlement =
  models.Settlement || model("Settlement", settlementSchema);
export const Refund = models.Refund || model("Refund", refundSchema);
export const WebhookEvent =
  models.WebhookEvent || model("WebhookEvent", webhookEventSchema);
export const FinancialAuditLog =
  models.FinancialAuditLog ||
  model("FinancialAuditLog", financialAuditLogSchema);
