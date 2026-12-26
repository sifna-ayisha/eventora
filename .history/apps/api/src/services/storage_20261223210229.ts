import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile, unlink, stat } from "node:fs/promises";
import path from "node:path";
import type { Express } from "express";

export interface StoredFileMetadata {
  relativePath: string;
  originalName: string;
  mimeType: string;
  size: number;
  sha256: string;
}

export interface FileStorage {
  store(
    tenantId: string,
    module: string,
    file: Express.Multer.File,
  ): Promise<StoredFileMetadata>;
  remove(relativePath: string): Promise<void>;
  resolve(relativePath: string): Promise<string>;
}

export class LocalFileStorage implements FileStorage {
  constructor(
    private readonly root: string = process.env.LOCAL_UPLOAD_DIR ||
      path.resolve(process.cwd(), "uploads"),
  ) {}

  async store(tenantId: string, module: string, file: Express.Multer.File) {
    if (!/^[a-f\d]{24}$/i.test(tenantId))
      throw new Error("Invalid tenant identifier");
    if (!/^[a-z0-9_-]+$/i.test(module))
      throw new Error("Invalid storage module");
    const safeName = path
      .basename(file.originalname)
      .replace(/[^a-zA-Z0-9._-]/g, "-");
    const directory = path.resolve(this.root, tenantId, module);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const storedName = `${randomUUID()}-${safeName}`;
    const absolutePath = path.resolve(directory, storedName);
    await writeFile(absolutePath, file.buffer, { mode: 0o600 });
    return {
      relativePath: path
        .relative(this.root, absolutePath)
        .replaceAll(path.sep, "/"),
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      sha256: createHash("sha256").update(file.buffer).digest("hex"),
    };
  }

  async resolve(relativePath: string) {
    const normalized = path.normalize(relativePath).replace(/^([/\\])+/, "");
    const absolute = path.resolve(this.root, normalized);
    const root = path.resolve(this.root);
    if (absolute !== root && !absolute.startsWith(`${root}${path.sep}`))
      throw new Error("Path traversal rejected");
    const info = await stat(absolute);
    if (!info.isFile()) throw new Error("Stored file not found");
    return absolute;
  }

  async remove(relativePath: string) {
    await unlink(await this.resolve(relativePath));
  }
}

export const fileStorage: FileStorage = new LocalFileStorage();
