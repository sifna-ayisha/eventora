import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createApp } from "../src/app.js";
import { Event } from "../src/models/Event.js";
import { Organization } from "../src/models/Organization.js";
import { OrganizationMembership } from "../src/models/OrganizationMembership.js";
import { User } from "../src/models/User.js";
import { AuditLog } from "../src/models/domain.js";

const app = createApp();
let replSet: MongoMemoryReplSet;
let adminId: mongoose.Types.ObjectId;
let adminCookie: string;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  await mongoose.connect(replSet.getUri());
  await Promise.all([Event.init(), Organization.init(), OrganizationMembership.init(), User.init(), AuditLog.init()]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await replSet.stop();
});

beforeEach(async () => {
  await Promise.all([Event.deleteMany({}), OrganizationMembership.deleteMany({}), User.deleteMany({}), Organization.deleteMany({}), AuditLog.deleteMany({})]);
  const admin = await User.create({ organizationId: null, name: "Platform Admin", email: "admin@example.test", passwordHash: "test-only", role: "SUPER_ADMIN" });
  adminId = admin._id;
  const token = jwt.sign({ role: "SUPER_ADMIN" }, process.env.JWT_SECRET!, { subject: String(adminId), expiresIn: "15m" });
  adminCookie = `mmp_session=${token}`;
});

describe("platform organization management", () => {
  it("creates an organization with its owner and filters platform events by organization", async () => {
    const created = await request(app).post("/api/v1/platform/organizations").set("Cookie", adminCookie).send({
      name: "Northstar Events",
      contactEmail: "contact@northstar.example",
      city: "Pune",
      plan: "STARTER",
      ownerName: "Avery Owner",
      ownerEmail: "avery@northstar.example",
      ownerPassword: "a-strong-initial-password",
    });
    expect(created.status).toBe(201);
    const organizationId = created.body.organization._id as string;
    expect(created.body.organization.slug).toBe("northstar-events");
    expect(created.body).not.toHaveProperty("ownerPassword");
    const ownerMembership = await OrganizationMembership.findOne({ organizationId, role: "ORGANIZATION_OWNER" }).lean();
    expect(ownerMembership?.isActive).toBe(true);

    const owner = await User.findById(ownerMembership?.userId).lean();
    expect(owner?.email).toBe("avery@northstar.example");
    await Event.create({ organizationId, createdBy: owner!._id, name: "Northstar Forum", slug: "northstar-forum", startsAt: new Date(Date.now() + 86_400_000), endsAt: new Date(Date.now() + 90_000_000), status: "PUBLISHED", visibility: "PUBLIC" });
    const another = await Organization.create({ name: "Other Events", slug: "other-events" });
    await Event.create({ organizationId: another._id, createdBy: adminId, name: "Other Forum", slug: "other-forum", startsAt: new Date(Date.now() + 86_400_000), endsAt: new Date(Date.now() + 90_000_000) });

    const filtered = await request(app).get(`/api/v1/platform/events?organization=${organizationId}`).set("Cookie", adminCookie);
    expect(filtered.status).toBe(200);
    expect(filtered.body.events).toHaveLength(1);
    expect(filtered.body.events[0].name).toBe("Northstar Forum");
    expect(filtered.body.events[0].organizationId.name).toBe("Northstar Events");
  });
});
