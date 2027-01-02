import { Router, type Request, type Response, type NextFunction } from "express";
import multer from "multer";
import path from "node:path";
import {
  allowRoles,
  requireAuth,
  requireOrganization,
  type AuthenticatedRequest,
} from "../middleware/auth.js";
import { fileStorage } from "../services/storage.js";
import { FileAsset } from "../models/FileAsset.js";
import { Event } from "../models/Event.js";
import { Organization } from "../models/Organization.js";
import { Speaker } from "../models/domain.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf",
    ];
    callback(null, allowed.includes(file.mimetype));
  },
});

function receiveUpload(req: Request, res: Response, next: NextFunction) {
  upload.single("file")(req, res, (error: unknown) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === "LIMIT_FILE_SIZE";
      return res.status(tooLarge ? 413 : 400).json({
        error: tooLarge
          ? "File is larger than the 10 MB upload limit"
          : "Choose one supported file to upload",
      });
    }
    return next(error);
  });
}

router.get("/public", async (req, res, next) => {
  const relativePath = typeof req.query.path === "string" ? req.query.path : "";
  if (!relativePath || relativePath.length > 500 || relativePath.includes(".."))
    return res.status(404).end();
  try {
    const asset = await FileAsset.findOne({ relativePath, mimeType: { $in: ["image/jpeg", "image/png", "image/webp"] } }).lean();
    if (!asset) return res.status(404).end();
    const [event, organization, speaker] = await Promise.all([
      Event.exists({ organizationId: asset.organizationId, status: "PUBLISHED", visibility: "PUBLIC", $or: [{ bannerUrl: relativePath }, { thumbnailUrl: relativePath }] }),
      Organization.exists({ _id: asset.organizationId, status: "ACTIVE", $or: [{ logoUrl: relativePath }, { bannerUrl: relativePath }] }),
      Speaker.exists({ organizationId: asset.organizationId, photoUrl: relativePath, isPublished: { $ne: false } }),
    ]);
    const orgHasPublicEvent = organization ? await Event.exists({ organizationId: asset.organizationId, status: "PUBLISHED", visibility: "PUBLIC" }) : false;
    if (!event && !orgHasPublicEvent && !speaker) return res.status(404).end();
    const absolutePath = await fileStorage.resolve(relativePath);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Cache-Control", "public, max-age=300, s-maxage=300");
    return res.sendFile(absolutePath);
  } catch (error) { return next(error); }
});

router.use(
  requireAuth,
  requireOrganization,
  allowRoles("ORGANIZATION_ADMIN", "EVENT_MANAGER"),
);

router.post(
  "/:module",
  receiveUpload,
  async (req: AuthenticatedRequest, res, next) => {
    if (!req.file)
      return res.status(400).json({
        error:
          "A supported file is required (JPEG, PNG, WebP or PDF, max 10 MB)",
      });
    const moduleName = req.params.module;
    if (typeof moduleName !== "string")
      return res.status(400).json({ error: "Invalid upload module" });
    try {
      const metadata = await fileStorage.store(
        req.user!.organizationId!,
        moduleName,
        req.file,
      );
      await FileAsset.create({
        organizationId: req.user!.organizationId!,
        module:
          moduleName === "event-banners"
            ? "event-banners"
            : moduleName === "speaker-photos"
              ? "speaker-photos"
              : moduleName === "receipts"
                ? "receipts"
            : moduleName === "tickets"
                  ? "tickets"
              : ["organization-logos", "organization-banners", "event-thumbnails"].includes(moduleName)
                ? moduleName
                : "other",
        ownerId: req.user!.id,
        ...metadata,
      });
      return res.status(201).json({ file: metadata });
    } catch (error) {
      return next(error);
    }
  },
);

router.get("/download", async (req: AuthenticatedRequest, res, next) => {
  const relativePath = typeof req.query.path === "string" ? req.query.path : "";
  if (!relativePath)
    return res.status(400).json({ error: "File path is required" });
  const prefix = `${req.user!.organizationId}/`;
  if (!relativePath.startsWith(prefix))
    return res
      .status(403)
      .json({ error: "File is outside your organization storage" });
  try {
    const absolutePath = await fileStorage.resolve(relativePath);
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.sendFile(absolutePath, {
      dotfiles: "deny",
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
