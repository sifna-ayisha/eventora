import mongoose from "mongoose";
const { Schema, model, models } = mongoose;
type Model<T> = mongoose.Model<T>;
import type { Types } from "mongoose";

interface FileAssetRecord {
  organizationId: Types.ObjectId;
  module: string;
  ownerId?: Types.ObjectId;
  originalName: string;
  relativePath: string;
  mimeType: string;
  size: number;
  sha256: string;
}

const fileAssetSchema = new Schema<FileAssetRecord>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      immutable: true,
      index: true,
    },
    module: {
      type: String,
      enum: ["event-banners", "event-thumbnails", "organization-logos", "organization-banners", "speaker-photos", "receipts", "tickets", "other"],
      required: true,
      index: true,
    },
    ownerId: { type: Schema.Types.ObjectId },
    originalName: { type: String, required: true, maxlength: 255 },
    relativePath: { type: String, required: true, unique: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true, min: 1, max: 10 * 1024 * 1024 },
    sha256: { type: String, required: true },
  },
  { timestamps: true, versionKey: false },
);

export const FileAsset =
  (models.FileAsset as Model<FileAssetRecord> | undefined) ||
  model<FileAssetRecord>("FileAsset", fileAssetSchema);
