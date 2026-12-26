import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createApp } from "../src/app.js";
import { User } from "../src/models/User.js";
import { CustomerOtp } from "../src/models/CustomerOtp.js";

const app = createApp();
let replSet: MongoMemoryReplSet;

beforeAll(async () => {
  process.env.EXOTEL_API_KEY = "test-key";
  process.env.EXOTEL_API_TOKEN = "test-token";
  process.env.EXOTEL_ACCOUNT_SID = "test-account";
  process.env.EXOTEL_FROM = "TESTID";
  process.env.EXOTEL_DLT_ENTITY_ID = "test-entity";
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  await mongoose.connect(replSet.getUri());
  await Promise.all([User.init(), CustomerOtp.init()]);
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await mongoose.disconnect();
  await replSet.stop();
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), CustomerOtp.deleteMany({})]);
});

describe("customer mobile OTP login", () => {
  it("sends through Exotel, throttles resends, verifies once, and issues the customer session", async () => {
    await User.create({
      organizationId: null,
      name: "Casey Attendee",
      email: "casey@example.test",
      phone: "+919876543210",
      passwordHash: "test-only",
      role: "CUSTOMER",
    });

    let sentBody = "";
    vi.stubGlobal("fetch", vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      sentBody = String(init?.body ?? "");
      return new Response(JSON.stringify({ SMSMessage: { Status: "queued" } }), { status: 200 });
    }));

    const requested = await request(app)
      .post("/api/v1/auth/customers/otp/request")
      .send({ phone: "+91 98765 43210" });
    expect(requested.status).toBe(202);
    const sms = new URLSearchParams(sentBody);
    expect(sms.get("To")).toBe("+919876543210");
    expect(sms.get("SmsType")).toBe("transactional");
    const code = sms.get("Body")?.match(/\b\d{6}\b/)?.[0];
    expect(code).toBeTruthy();

    const throttled = await request(app)
      .post("/api/v1/auth/customers/otp/request")
      .send({ phone: "+919876543210" });
    expect(throttled.status).toBe(429);

    const signedIn = await request(app)
      .post("/api/v1/auth/customers/otp/verify")
      .send({ phone: "+919876543210", code });
    expect(signedIn.status).toBe(200);
    expect(signedIn.body.user).toMatchObject({ name: "Casey Attendee", phone: "+919876543210", role: "CUSTOMER" });
    expect(signedIn.headers["set-cookie"][0]).toContain("HttpOnly");

    const replay = await request(app)
      .post("/api/v1/auth/customers/otp/verify")
      .send({ phone: "+919876543210", code });
    expect(replay.status).toBe(401);
  });
});
