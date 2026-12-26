import mongoose from "mongoose";
const { Schema, model, models } = mongoose;

interface CustomerOtpRecord {
  phone: string;
  codeHash: string;
  expiresAt: Date;
  attempts: number;
  sentAt: Date;
  createdAt: Date;
}

const customerOtpSchema = new Schema<CustomerOtpRecord>(
  {
    phone: { type: String, required: true, unique: true },
    codeHash: { type: String, required: true, select: false },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
    attempts: { type: Number, default: 0 },
    sentAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

export const CustomerOtp =
  (models.CustomerOtp as mongoose.Model<CustomerOtpRecord> | undefined) ||
  model<CustomerOtpRecord>("CustomerOtp", customerOtpSchema);
