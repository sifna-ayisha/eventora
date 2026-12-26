import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-jwt-secret-with-more-than-thirty-two-characters";
process.env.LOCAL_UPLOAD_DIR = mkdtempSync(path.join(tmpdir(), "eventora-upload-test-"));
