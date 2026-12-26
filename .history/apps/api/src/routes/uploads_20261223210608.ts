import { Router } from "express";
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

router.use(
  requireAuth,
  requireOrganization,
  allowRoles("ORGANIZATION_ADMIN", "EVENT_MANAGER"),
);

router.post(
  "/:module",
  upload.single("file"),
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
          req.params.module === "event-banners"
            ? "event-banners"
            : req.params.module === "speaker-photos"
              ? "speaker-photos"
              : req.params.module === "receipts"
                ? "receipts"
                : req.params.module === "tickets"
                  ? "tickets"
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
