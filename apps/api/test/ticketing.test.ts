import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createApp } from "../src/app.js";
import { Event } from "../src/models/Event.js";
import { Organization } from "../src/models/Organization.js";
import { User } from "../src/models/User.js";
import { CheckIn, EventRegistration, Notification, Ticket } from "../src/models/domain.js";
import { decryptVerificationToken, makeQrPng } from "../src/services/tickets.js";
import { sendRegistrationConfirmation } from "../src/services/email.js";
import { fileStorage } from "../src/services/storage.js";

const app = createApp();
let replSet: MongoMemoryReplSet;
let organizationId: mongoose.Types.ObjectId;
let eventId: mongoose.Types.ObjectId;
let eventSlug: string;
let categoryId: string;
let adminId: mongoose.Types.ObjectId;
let customerId: mongoose.Types.ObjectId;
let otherCustomerId: mongoose.Types.ObjectId;
let adminCookie: string;
let customerCookie: string;
let otherCustomerCookie: string;

function cookieFor(userId: mongoose.Types.ObjectId) {
  const token = jwt.sign({ role: "test" }, process.env.JWT_SECRET!, {
    subject: String(userId),
    expiresIn: "15m",
  });
  return `mmp_session=${token}`;
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  await mongoose.connect(replSet.getUri());
  await Promise.all([
    Event.init(),
    Organization.init(),
    User.init(),
    EventRegistration.init(),
    Ticket.init(),
    CheckIn.init(),
    Notification.init(),
  ]);
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await mongoose.disconnect();
  await replSet.stop();
});

beforeEach(async () => {
  process.env.REDIS_URL = "";
  process.env.RESEND_API_KEY = "";
  process.env.EMAIL_FROM = "";
  await Promise.all([
    CheckIn.deleteMany({}),
    EventRegistration.deleteMany({}),
    Ticket.deleteMany({}),
    Notification.deleteMany({}),
    Event.deleteMany({}),
    User.deleteMany({}),
    Organization.deleteMany({}),
  ]);
  const organization = await Organization.create({
    name: "Ticketing Test Organization",
    slug: "ticketing-test-organization",
  });
  organizationId = organization._id;
  const admin = await User.create({
    organizationId,
    name: "Organizer Admin",
    email: "organizer@test.example",
    passwordHash: "not-used",
    role: "ORGANIZATION_ADMIN",
  });
  adminId = admin._id;
  const customer = await User.create({
    organizationId: null,
    name: "Riley Attendee",
    email: "riley@test.example",
    passwordHash: "not-used",
    role: "CUSTOMER",
  });
  customerId = customer._id;
  const otherCustomer = await User.create({
    organizationId: null,
    name: "Jordan Attendee",
    email: "jordan@test.example",
    passwordHash: "not-used",
    role: "CUSTOMER",
  });
  otherCustomerId = otherCustomer._id;
  const event = await Event.create({
    organizationId,
    createdBy: adminId,
    name: "Eventora Ticketing Test",
    slug: "eventora-ticketing-test",
    description: "A real ticketing integration test event.",
    startsAt: new Date(Date.now() + 86_400_000),
    endsAt: new Date(Date.now() + 90_000_000),
    status: "PUBLISHED",
    visibility: "PUBLIC",
    registrationsEnabled: true,
    capacity: 10,
    ticketCategories: [{ name: "General admission", price: 0, capacity: 10 }],
  });
  eventId = event._id;
  eventSlug = event.slug;
  categoryId = String(event.ticketCategories[0]._id);
  adminCookie = cookieFor(adminId);
  customerCookie = cookieFor(customerId);
  otherCustomerCookie = cookieFor(otherCustomerId);
});

async function register(cookie = customerCookie) {
  return request(app)
    .post(`/api/v1/events/public/${eventSlug}/register`)
    .set("Cookie", cookie)
    .send({ ticketCategoryId: categoryId, answers: {} });
}

describe("Phase 2 ticketing", () => {
  it("issues a unique ticket and registration, returns a QR, and reports disabled email honestly", async () => {
    const created = await register();
    expect(created.status).toBe(201);
    expect(created.body.registration.registrationCode).toMatch(/^MMP-[A-F0-9]{16}$/);
    expect(created.body.ticket.ticketNumber).toMatch(/^EVT-[A-F0-9]{14}$/);
    expect(created.body.ticket.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(created.body.emailStatus).toBe("DISABLED");
    const ticket = await Ticket.findById(created.body.ticket.id)
      .select("+verificationTokenEncrypted +verificationTokenHash")
      .lean();
    expect(ticket).not.toBeNull();
    expect(ticket?.verificationTokenHash).not.toBe(decryptVerificationToken(ticket!.verificationTokenEncrypted));
    const second = await register(otherCustomerCookie);
    expect(second.status).toBe(201);
    expect(second.body.ticket.ticketNumber).not.toBe(created.body.ticket.ticketNumber);
    expect(second.body.registration.registrationCode).not.toBe(created.body.registration.registrationCode);
    expect(await EventRegistration.countDocuments({ eventId })).toBe(2);
    expect(await Ticket.countDocuments({ registrationId: ticket!.registrationId })).toBe(1);
    expect((await Event.findById(eventId).lean())?.registrationCount).toBe(2);
    const duplicate = await register();
    expect(duplicate.status).toBe(409);
  });

  it("checks QR token and manual ticket number, rejects invalid and cross-tenant access, and prevents concurrent reuse", async () => {
    const registered = await register();
    const ticket = await Ticket.findById(registered.body.ticket.id)
      .select("+verificationTokenEncrypted")
      .lean();
    const token = decryptVerificationToken(ticket!.verificationTokenEncrypted);
    const invalid = await request(app)
      .post("/api/v1/events/check-in/verify")
      .set("Cookie", adminCookie)
      .send({ token: "x".repeat(40) });
    expect(invalid.status).toBe(404);
    expect(invalid.body.status).toBe("INVALID");

    const otherOrganization = await Organization.create({
      name: "Another Ticketing Tenant",
      slug: "another-ticketing-tenant",
    });
    const otherAdmin = await User.create({
      organizationId: otherOrganization._id,
      name: "Other Organizer",
      email: "other-organizer@test.example",
      passwordHash: "not-used",
      role: "ORGANIZATION_ADMIN",
    });
    const crossTenant = await request(app)
      .post("/api/v1/events/check-in/verify")
      .set("Cookie", cookieFor(otherAdmin._id))
      .send({ ticketNumber: registered.body.ticket.ticketNumber });
    expect(crossTenant.status).toBe(404);
    expect(crossTenant.body.status).toBe("INVALID");

    const responses = await Promise.all([
      request(app).post("/api/v1/events/check-in/verify").set("Cookie", adminCookie).send({ token }),
      request(app).post("/api/v1/events/check-in/verify").set("Cookie", adminCookie).send({ ticketNumber: registered.body.ticket.ticketNumber }),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(await CheckIn.countDocuments({ organizationId, eventId })).toBe(1);
    expect((await Ticket.findById(ticket!._id).lean())?.status).toBe("USED");
  });

  it("enforces event assignment and ticket ownership, and generates a downloadable PDF", async () => {
    const bannerImage = await makeQrPng("test-banner-image");
    const banner = await fileStorage.store(
      String(organizationId),
      "event-banners",
      {
        originalname: "ticket-test-banner.png",
        mimetype: "image/png",
        size: bannerImage.length,
        buffer: bannerImage,
      } as Express.Multer.File,
    );
    await Event.updateOne({ _id: eventId }, { $set: { bannerUrl: banner.relativePath } });
    const registered = await register();
    const ticketId = registered.body.ticket.id as string;
    const pdf = await request(app)
      .get(`/api/v1/customers/tickets/${ticketId}/pdf`)
      .set("Cookie", customerCookie);
    expect(pdf.status).toBe(200);
    expect(pdf.headers["content-type"]).toContain("application/pdf");
    expect(pdf.body.subarray(0, 4).toString()).toBe("%PDF");

    const customerTicket = await request(app)
      .get(`/api/v1/customers/tickets/${ticketId}`)
      .set("Cookie", customerCookie);
    expect(customerTicket.status).toBe(200);
    expect(customerTicket.body.ticket.ticketNumber).toBe(registered.body.ticket.ticketNumber);
    const otherOwner = await request(app)
      .get(`/api/v1/customers/tickets/${ticketId}`)
      .set("Cookie", otherCustomerCookie);
    expect(otherOwner.status).toBe(404);

    const eventManager = await User.create({
      organizationId,
      name: "Unassigned Event Manager",
      email: "manager@test.example",
      passwordHash: "not-used",
      role: "EVENT_MANAGER",
      assignedEventIds: [],
    });
    const denied = await request(app)
      .get(`/api/v1/events/${eventId}/attendance`)
      .set("Cookie", cookieFor(eventManager._id));
    expect(denied.status).toBe(403);
    const deniedPdf = await request(app)
      .get(`/api/v1/events/${eventId}/tickets/${ticketId}/pdf`)
      .set("Cookie", cookieFor(eventManager._id));
    expect(deniedPdf.status).toBe(404);
  });

  it("uses non-transactional MongoDB registration fallback with unique tickets", async () => {
    const db = mongoose.connection.db!;
    const admin = vi.spyOn(db, "admin").mockReturnValue({
      command: vi.fn().mockResolvedValue({ ok: 1 }),
    } as unknown as ReturnType<typeof db.admin>);
    try {
      const created = await register();
      expect(created.status).toBe(201);
      expect(created.body.ticket.ticketNumber).toMatch(/^EVT-[A-F0-9]{14}$/);
      expect(await Ticket.countDocuments({ eventId })).toBe(1);
      expect((await Event.findById(eventId).lean())?.registrationCount).toBe(1);
    } finally {
      admin.mockRestore();
    }
  });
});

describe("Resend confirmation", () => {
  it("includes the QR and PDF, and surfaces provider failure", async () => {
    const details = {
      organizationName: "Eventora Test",
      organizationEmail: "hello@test.example",
      organizationPhone: "+1 555 0100",
      eventName: "Test Summit",
      eventBannerUrl: "",
      customerName: "Riley Attendee",
      registrationCode: "MMP-0123456789ABCDEF",
      ticketNumber: "EVT-0123456789ABCD",
      ticketId: "0123456789abcdef01234567",
      ticketCategory: "General admission",
      startsAt: new Date(Date.now() + 86_400_000),
      endsAt: new Date(Date.now() + 90_000_000),
      timeZone: "UTC",
      venue: "Test Hall",
      verificationToken: "x".repeat(43),
    };
    process.env.RESEND_API_KEY = "test-resend-key";
    process.env.EMAIL_FROM = "Eventora <tickets@example.test>";
    let sentBody = "";
    vi.stubGlobal("fetch", vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      sentBody = String(init?.body || "");
      return new Response(JSON.stringify({ id: "email-test-id" }), { status: 200 });
    }));
    expect(await sendRegistrationConfirmation("riley@test.example", details)).toBe("email-test-id");
    const message = JSON.parse(sentBody) as { html: string; attachments: Array<{ filename: string; content_id?: string }> };
    expect(message.html).toContain("cid:eventora-ticket-qr");
    expect(message.attachments).toHaveLength(2);
    expect(message.attachments.some((attachment) => attachment.content_id === "eventora-ticket-qr")).toBe(true);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ message: "provider rejected request" }), { status: 422 })));
    await expect(sendRegistrationConfirmation("riley@test.example", details)).rejects.toThrow("EMAIL_PROVIDER_422");
  });
});
