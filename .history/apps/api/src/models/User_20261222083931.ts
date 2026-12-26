import { Schema, model, models } from "mongoose";

const userSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", default: null, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ["SUPER_ADMIN", "ORGANIZATION_ADMIN", "EVENT_MANAGER", "VOLUNTEER", "CUSTOMER"], required: true },
  assignedEventIds: [{ type: Schema.Types.ObjectId, ref: "Event" }],
  notificationPreferences: { email: { type: Boolean, default: true }, sms: { type: Boolean, default: false }, whatsapp: { type: Boolean, default: false } },
  isActive: { type: Boolean, default: true },
}, { timestamps: true, versionKey: false });

userSchema.index({ organizationId: 1, email: 1 }, { unique: true, partialFilterExpression: { organizationId: { $type: "objectId" } } });
userSchema.index({ email: 1, role: 1 });

export const User = models.User || model("User", userSchema);
