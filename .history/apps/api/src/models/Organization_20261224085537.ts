import mongoose from "mongoose";
import type { Types } from "mongoose";
const { Schema, model, models } = mongoose;
type Model<T> = mongoose.Model<T>;

interface OrganizationRecord {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  logoUrl: string;
  timeZone: string;
  plan: "FREE" | "STARTER" | "PROFESSIONAL" | "ENTERPRISE";
  status: "ACTIVE" | "SUSPENDED";
}

const organizationSchema = new Schema<OrganizationRecord>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      unique: true,
      index: true,
    },
    logoUrl: { type: String, default: "" },
    timeZone: { type: String, default: "UTC" },
    plan: {
      type: String,
      enum: ["FREE", "STARTER", "PROFESSIONAL", "ENTERPRISE"],
      default: "FREE",
    },
    status: { type: String, enum: ["ACTIVE", "SUSPENDED"], default: "ACTIVE" },
  },
  { timestamps: true, versionKey: false },
);

export const Organization =
  (models.Organization as Model<OrganizationRecord> | undefined) ||
  model<OrganizationRecord>("Organization", organizationSchema);
