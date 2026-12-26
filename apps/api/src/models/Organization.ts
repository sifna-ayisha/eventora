import mongoose from "mongoose";
import type { Types } from "mongoose";
const { Schema, model, models } = mongoose;
type Model<T> = mongoose.Model<T>;

interface OrganizationRecord {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  description: string;
  logoUrl: string;
  bannerUrl: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  city: string;
  socialLinks: { instagram: string; linkedin: string; x: string };
  timeZone: string;
  plan: "FREE" | "STARTER" | "PROFESSIONAL" | "ENTERPRISE";
  status: "ACTIVE" | "SUSPENDED" | "ARCHIVED";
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
    description: { type: String, default: "", maxlength: 2000 },
    logoUrl: { type: String, default: "" },
    bannerUrl: { type: String, default: "" },
    email: { type: String, default: "", lowercase: true, trim: true },
    phone: { type: String, default: "", trim: true },
    website: { type: String, default: "", trim: true },
    address: { type: String, default: "", trim: true },
    city: { type: String, default: "", trim: true },
    socialLinks: {
      instagram: { type: String, default: "" },
      linkedin: { type: String, default: "" },
      x: { type: String, default: "" },
    },
    timeZone: { type: String, default: "UTC" },
    plan: {
      type: String,
      enum: ["FREE", "STARTER", "PROFESSIONAL", "ENTERPRISE"],
      default: "FREE",
    },
    status: {
      type: String,
      enum: ["ACTIVE", "SUSPENDED", "ARCHIVED"],
      default: "ACTIVE",
    },
  },
  { timestamps: true, versionKey: false },
);

export const Organization =
  (models.Organization as Model<OrganizationRecord> | undefined) ||
  model<OrganizationRecord>("Organization", organizationSchema);
