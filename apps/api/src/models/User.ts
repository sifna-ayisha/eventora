import mongoose from "mongoose";
import type { Types } from "mongoose";
const { Schema, model, models } = mongoose;
type Model<T> = mongoose.Model<T>;

interface UserRecord {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId | null;
  name: string;
  email: string;
  phone?: string;
  passwordHash: string;
  role:
    | "SUPER_ADMIN"
    | "ORGANIZATION_ADMIN"
    | "EVENT_MANAGER"
    | "VOLUNTEER"
    | "CUSTOMER";
  assignedEventIds: Types.ObjectId[];
  notificationPreferences: { email: boolean; sms: boolean; whatsapp: boolean };
  isActive: boolean;
  emailVerified: boolean;
  passwordResetTokenHash: string | null;
  passwordResetExpiresAt: Date | null;
  emailVerificationTokenHash: string | null;
}

const userSchema = new Schema<UserRecord>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      default: null,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: [
        "SUPER_ADMIN",
        "ORGANIZATION_ADMIN",
        "EVENT_MANAGER",
        "VOLUNTEER",
        "CUSTOMER",
      ],
      required: true,
    },
    assignedEventIds: [{ type: Schema.Types.ObjectId, ref: "Event" }],
    notificationPreferences: {
      email: { type: Boolean, default: true },
      sms: { type: Boolean, default: false },
      whatsapp: { type: Boolean, default: false },
    },
    isActive: { type: Boolean, default: true },
    emailVerified: { type: Boolean, default: false },
    passwordResetTokenHash: { type: String, default: null, select: false },
    passwordResetExpiresAt: { type: Date, default: null, select: false },
    emailVerificationTokenHash: { type: String, default: null, select: false },
  },
  { timestamps: true, versionKey: false },
);

userSchema.index(
  { organizationId: 1, email: 1 },
  {
    unique: true,
    partialFilterExpression: { organizationId: { $type: "objectId" } },
  },
);
userSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { role: "CUSTOMER" } },
);
userSchema.index({ email: 1, role: 1 });
userSchema.index(
  { phone: 1 },
  { unique: true, partialFilterExpression: { phone: { $type: "string" } } },
);

export const User =
  (models.User as Model<UserRecord> | undefined) ||
  model<UserRecord>("User", userSchema);
