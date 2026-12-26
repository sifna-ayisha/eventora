import { Schema, model, models } from "mongoose";

const organizationSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  slug: { type: String, required: true, lowercase: true, trim: true, unique: true, index: true },
  logoUrl: { type: String, default: "" },
  timeZone: { type: String, default: "UTC" },
  plan: { type: String, enum: ["FREE", "STARTER", "PROFESSIONAL", "ENTERPRISE"], default: "FREE" },
  status: { type: String, enum: ["ACTIVE", "SUSPENDED"], default: "ACTIVE" },
}, { timestamps: true, versionKey: false });

export const Organization = models.Organization || model("Organization", organizationSchema);
