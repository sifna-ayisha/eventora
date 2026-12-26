import mongoose from "mongoose";
import type { Types } from "mongoose";
const { Schema, model, models } = mongoose;
type Model<T> = mongoose.Model<T>;

interface OrganizationMembershipRecord {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  userId: Types.ObjectId;
  role:
    | "ORGANIZATION_OWNER"
    | "ORGANIZATION_ADMIN"
    | "EVENT_MANAGER"
    | "VOLUNTEER";
  permissions: string[];
  isActive: boolean;
}

const membershipSchema = new Schema<OrganizationMembershipRecord>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      immutable: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
      index: true,
    },
    role: {
      type: String,
      enum: [
        "ORGANIZATION_OWNER",
        "ORGANIZATION_ADMIN",
        "EVENT_MANAGER",
        "VOLUNTEER",
      ],
      required: true,
    },
    permissions: [{ type: String, trim: true }],
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false },
);

membershipSchema.index({ organizationId: 1, userId: 1 }, { unique: true });

export const OrganizationMembership =
  (models.OrganizationMembership as
    | Model<OrganizationMembershipRecord>
    | undefined) ||
  model<OrganizationMembershipRecord>(
    "OrganizationMembership",
    membershipSchema,
  );
