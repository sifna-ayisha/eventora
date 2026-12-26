import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { rm } from "node:fs/promises";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createApp } from "../src/app.js";
import { Organization } from "../src/models/Organization.js";
import { OrganizationMembership } from "../src/models/OrganizationMembership.js";
import { User } from "../src/models/User.js";
import { FileAsset } from "../src/models/FileAsset.js";

const app = createApp();
let replSet: MongoMemoryReplSet;
let organizationId: mongoose.Types.ObjectId;
let organizerId: mongoose.Types.ObjectId;
let organizerCookie: string;

function session(userId: string, role = "ORGANIZATION_ADMIN") {
  const token = jwt.sign({ role }, process.env.JWT_SECRET!, { subject: userId, expiresIn: "15m" });
  return `mmp_session=${token}`;
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  await mongoose.connect(replSet.getUri());
  await Promise.all([Organization.init(), OrganizationMembership.init(), User.init(), FileAsset.init()]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await replSet.stop();
  await rm(process.env.LOCAL_UPLOAD_DIR!, { recursive: true, force: true });
});

beforeEach(async () => {
  await Promise.all([FileAsset.deleteMany({}), OrganizationMembership.deleteMany({}), User.deleteMany({}), Organization.deleteMany({})]);
  const organization = await Organization.create({ name: "Upload workspace", slug: "upload-workspace" });
  organizationId = organization._id;
  const organizer = await User.create({ organizationId, name: "Upload Organizer", email: "upload@example.test", passwordHash: "test-only", role: "ORGANIZATION_ADMIN" });
  organizerId = organizer._id;
  await OrganizationMembership.create({ organizationId, userId: organizerId, role: "ORGANIZATION_OWNER", permissions: ["*"], isActive: true });
  organizerCookie = `${session(String(organizerId))}; eventora_active_org=${organizationId}`;
});

describe("tenant image uploads", () => {
  it("stores an image, serves it to its tenant, and rejects oversized uploads cleanly", async () => {
    const uploaded = await request(app)
      .post("/api/v1/uploads/event-banners")
      .set("Cookie", organizerCookie)
      .attach("file", Buffer.from("test-png-image-data"), { filename: "banner.png", contentType: "image/png" });
    expect(uploaded.status).toBe(201);
    const relativePath = uploaded.body.file.relativePath as string;
    expect(relativePath).toContain(`${organizationId}/event-banners/`);

    const preview = await request(app)
      .get(`/api/v1/uploads/download?path=${encodeURIComponent(relativePath)}`)
      .set("Cookie", organizerCookie);
    expect(preview.status).toBe(200);
    expect(preview.headers["content-type"]).toContain("image/png");

    const foreignOrganization = await Organization.create({ name: "Other workspace", slug: "other-upload-workspace" });
    const foreignUser = await User.create({ organizationId: foreignOrganization._id, name: "Other Organizer", email: "other-upload@example.test", passwordHash: "test-only", role: "ORGANIZATION_ADMIN" });
    await OrganizationMembership.create({ organizationId: foreignOrganization._id, userId: foreignUser._id, role: "ORGANIZATION_OWNER", permissions: ["*"], isActive: true });
    const foreignCookie = `${session(String(foreignUser._id))}; eventora_active_org=${foreignOrganization._id}`;
    expect((await request(app).get(`/api/v1/uploads/download?path=${encodeURIComponent(relativePath)}`).set("Cookie", foreignCookie)).status).toBe(403);

    const oversized = await request(app)
      .post("/api/v1/uploads/event-banners")
      .set("Cookie", organizerCookie)
      .attach("file", Buffer.alloc(10 * 1024 * 1024 + 1), { filename: "large.png", contentType: "image/png" });
    expect(oversized.status).toBe(413);
    expect(oversized.body.error).toContain("10 MB");
  });
});
