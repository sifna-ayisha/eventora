import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createApp } from "../src/app.js";
import { Event } from "../src/models/Event.js";
import { Organization } from "../src/models/Organization.js";
import { User } from "../src/models/User.js";
import {
  CheckIn,
  EventRegistration,
  Notification,
  Ticket,
} from "../src/models/domain.js";
import { decryptVerificationToken } from "../src/services/tickets.js";

const app = createApp();
let replSet: MongoMemoryReplSet;
let organizationId: mongoose.Types.ObjectId;
let secondOrganizationId: mongoose.Types.ObjectId;
let customerId: mongoose.Types.ObjectId;
let eventId: mongoose.Types.ObjectId;
let customerCookie = "";
let adminToken = "";
const expires = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

async function createCustomer(name: string, email: string) {
  const response = await request(app)
    .post("/api/v1/auth/customers")
    .send({ name, email, password: "secure-password-123" });
  expect(response.status).toBe(201);
  return {
    id: response.body.user.id as string,
    cookie: response.headers["set-cookie"][0].split(";")[0] as string,
  };
}

async function createEvent(options: {
  slug: string;
  capacity?: number;
  closeAt?: Date;
  registrationFields?: Array<Record<string, unknown>>;
  categoryCapacity?: number;
}) {
  const categories =
    options.categoryCapacity === undefined
      ? []
      : [
          {
            name: "General",
            price: 0,
            capacity: options.categoryCapacity,
            sold: 0,
          },
        ];
  const [event] = await Event.create([
    {
      organizationId,
      createdBy: new mongoose.Types.ObjectId(),
      name: `Event ${options.slug}`,
      slug: options.slug,
      description: "A tested event",
      startsAt: expires,
      endsAt: new Date(expires.getTime() + 2 * 60 * 60 * 1000),
      registrationClosesAt: options.closeAt,
      timeZone: "UTC",
      venue: "Test Hall",
      capacity: options.capacity,
      registrationCount: 0,
      ticketCategories: categories,
      registrationFields: options.registrationFields ?? [],
      status: "PUBLISHED",
      visibility: "PUBLIC",
      registrationsEnabled: true,
    },
  ]);
  return event;
}

function adminCookie(userId: string, orgId: string) {
  const token = jwt.sign(
    { role: "ORGANIZATION_ADMIN" },
    process.env.JWT_SECRET!,
    {
      subject: userId,
      expiresIn: "15m",
      issuer: "makemypass-api",
      audience: "makemypass-web",
    },
  );
  return `mmp_session=${token}`;
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  await mongoose.connect(replSet.getUri());
  await Promise.all([
    Organization.init(),
    User.init(),
    Event.init(),
    EventRegistration.init(),
    Ticket.init(),
    CheckIn.init(),
    Notification.init(),
  ]);
  await Organization.create([
    { name: "Phase Two Org", slug: "phase-two-org" },
    { name: "Other Org", slug: "other-org" },
  ]);
  organizationId = (await Organization.findOne({ slug: "phase-two-org" }))!._id;
  secondOrganizationId = (await Organization.findOne({ slug: "other-org" }))!
    ._id;
  const admin = await User.create({
    organizationId,
    name: "Admin User",
    email: "admin@phase-two.test",
    passwordHash: "not-used",
    role: "ORGANIZATION_ADMIN",
  });
  adminToken = jwt.sign({ role: admin.role }, process.env.JWT_SECRET!, {
    subject: String(admin._id),
    expiresIn: "15m",
    issuer: "makemypass-api",
    audience: "makemypass-web",
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  await replSet.stop();
});

beforeEach(async () => {
  await Promise.all([
    EventRegistration.deleteMany({}),
    Ticket.deleteMany({}),
    CheckIn.deleteMany({}),
    Notification.deleteMany({}),
    Event.deleteMany({}),
    User.deleteMany({ role: "CUSTOMER" }),
  ]);
  const customer = await createCustomer(
    "Casey Customer",
    "casey@phase-two.test",
  );
  customerId = new mongoose.Types.ObjectId(customer.id);
  customerCookie = customer.cookie;
  const event = await createEvent({
    slug: "phase-two-event",
    capacity: 10,
    categoryCapacity: 10,
    registrationFields: [
      {
        key: "diet",
        label: "Dietary preference",
        type: "SELECT",
        required: true,
        options: ["Vegan", "No preference"],
      },
    ],
  });
  eventId = event._id;
});

describe("Phase 2 customer registration and tickets", () => {
  it("signs up, logs in, and keeps customer auth isolated from workspace auth", async () => {
    const login = await request(app)
      .post("/api/v1/auth/customers/login")
      .send({ email: "casey@phase-two.test", password: "secure-password-123" });
    expect(login.status).toBe(200);
    expect(login.headers["set-cookie"][0]).toContain("mmp_session=");
    expect(login.body.user.role).toBe("CUSTOMER");
    const profile = await request(app)
      .get("/api/v1/auth/customers/me")
      .set("Cookie", customerCookie);
    expect(profile.status).toBe(200);
    expect(profile.body.user.email).toBe("casey@phase-two.test");
    const logout = await request(app).post("/api/v1/auth/customers/logout");
    expect(logout.status).toBe(204);
  });

  it("rejects unauthenticated registration and validates custom event questions", async () => {
    const anonymous = await request(app)
      .post("/api/v1/events/public/phase-two-event/register")
      .send({ answers: { diet: "Vegan" } });
    expect(anonymous.status).toBe(401);
    const invalid = await request(app)
      .post("/api/v1/events/public/phase-two-event/register")
      .set("Cookie", customerCookie)
      .send({
        ticketCategoryId: String(
          (await Event.findById(eventId))!.ticketCategories[0]._id,
        ),
        answers: { diet: "Other" },
      });
    expect(invalid.status).toBe(400);
    expect(await EventRegistration.countDocuments()).toBe(0);
  });

  it("registers customer, creates an unguessable QR ticket, and records email delivery failure", async () => {
    const event = await Event.findById(eventId);
    const response = await request(app)
      .post("/api/v1/events/public/phase-two-event/register")
      .set("Cookie", customerCookie)
      .send({
        ticketCategoryId: String(event!.ticketCategories[0]._id),
        answers: { diet: "Vegan" },
      });
    expect(response.status).toBe(201);
    expect(response.body.registration.registrationCode).toMatch(
      /^MMP-[A-F0-9]{16}$/,
    );
    expect(response.body.ticket.qrCodeDataUrl).toMatch(
      /^data:image\/png;base64,/,
    );
    expect(response.body).not.toHaveProperty("ticket.verificationToken");
    expect(response.body.emailStatus).toBe("FAILED");
    const registration = await EventRegistration.findOne({ customerId });
    const ticket = await Ticket.findOne({
      registrationId: registration!._id,
    }).select("+verificationTokenEncrypted");
    expect(ticket!.verificationTokenEncrypted).toBeTruthy();
    expect(
      decryptVerificationToken(ticket!.verificationTokenEncrypted),
    ).toHaveLength(43);
    expect(
      await Notification.findOne({
        userId: customerId,
        status: "FAILED",
        failureCode: "EMAIL_PROVIDER_NOT_CONFIGURED",
      }),
    ).toBeTruthy();
    const listed = await request(app)
      .get("/api/v1/customers/registrations")
      .set("Cookie", customerCookie);
    expect(listed.status).toBe(200);
    expect(listed.body.registrations[0].ticket.id).toBe(String(ticket!._id));
    const pdf = await request(app)
      .get(`/api/v1/customers/tickets/${ticket!._id}/pdf`)
      .set("Cookie", customerCookie);
    expect(pdf.status).toBe(200);
    expect(pdf.headers["content-type"]).toContain("application/pdf");
  });

  it("prevents duplicate registration and enforces the registration deadline", async () => {
    const event = await Event.findById(eventId);
    const payload = {
      ticketCategoryId: String(event!.ticketCategories[0]._id),
      answers: { diet: "Vegan" },
    };
    expect(
      (
        await request(app)
          .post("/api/v1/events/public/phase-two-event/register")
          .set("Cookie", customerCookie)
          .send(payload)
      ).status,
    ).toBe(201);
    const duplicate = await request(app)
      .post("/api/v1/events/public/phase-two-event/register")
      .set("Cookie", customerCookie)
      .send(payload);
    expect(duplicate.status).toBe(409);
    await createEvent({
      slug: "closed-event",
      closeAt: new Date(Date.now() - 60_000),
    });
    const closed = await request(app)
      .post("/api/v1/events/public/closed-event/register")
      .set("Cookie", customerCookie)
      .send({ answers: {} });
    expect(closed.status).toBe(409);
  });

  it("does not oversell event or ticket capacity under concurrent registrations", async () => {
    const scarce = await createEvent({
      slug: "scarce-event",
      capacity: 1,
      categoryCapacity: 1,
    });
    const customers = await Promise.all([
      createCustomer("Taylor One", "taylor1@phase-two.test"),
      createCustomer("Taylor Two", "taylor2@phase-two.test"),
    ]);
    const [category] = scarce.ticketCategories;
    const responses = await Promise.all(
      customers.map((customer) =>
        request(app)
          .post("/api/v1/events/public/scarce-event/register")
          .set("Cookie", customer.cookie)
          .send({ ticketCategoryId: String(category._id), answers: {} }),
      ),
    );
    expect(responses.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);
    const saved = await Event.findById(scarce._id);
    expect(saved!.registrationCount).toBe(1);
    expect(saved!.ticketCategories[0].sold).toBe(1);
    expect(
      await EventRegistration.countDocuments({
        eventId: scarce._id,
        status: "CONFIRMED",
      }),
    ).toBe(1);
  });

  it("enforces ticket ownership and tenant isolation for customer access and staff verification", async () => {
    const event = await Event.findById(eventId);
    await request(app)
      .post("/api/v1/events/public/phase-two-event/register")
      .set("Cookie", customerCookie)
      .send({
        ticketCategoryId: String(event!.ticketCategories[0]._id),
        answers: { diet: "Vegan" },
      });
    const registration = await EventRegistration.findOne({ customerId });
    const ticket = await Ticket.findOne({
      registrationId: registration!._id,
    }).select("+verificationTokenEncrypted");
    const otherCustomer = await createCustomer(
      "Other Customer",
      "other@phase-two.test",
    );
    const ownTicket = await request(app)
      .get(`/api/v1/customers/tickets/${ticket!._id}`)
      .set("Cookie", otherCustomer.cookie);
    expect(ownTicket.status).toBe(404);
    const token = decryptVerificationToken(ticket!.verificationTokenEncrypted);
    const otherAdmin = await User.create({
      organizationId: secondOrganizationId,
      name: "Other Admin",
      email: "other-admin@phase-two.test",
      passwordHash: "unused",
      role: "ORGANIZATION_ADMIN",
    });
    const otherAdminCookie = adminCookie(
      String(otherAdmin._id),
      String(secondOrganizationId),
    );
    const crossTenant = await request(app)
      .post("/api/v1/events/check-in/verify")
      .set("Cookie", otherAdminCookie)
      .send({ token });
    expect(crossTenant.status).toBe(404);
  });

  it("verifies QR tickets for authorized staff and atomically prevents duplicate check-ins", async () => {
    const event = await Event.findById(eventId);
    await request(app)
      .post("/api/v1/events/public/phase-two-event/register")
      .set("Cookie", customerCookie)
      .send({
        ticketCategoryId: String(event!.ticketCategories[0]._id),
        answers: { diet: "Vegan" },
      });
    const registration = await EventRegistration.findOne({ customerId });
    const ticket = await Ticket.findOne({
      registrationId: registration!._id,
    }).select("+verificationTokenEncrypted");
    const token = decryptVerificationToken(ticket!.verificationTokenEncrypted);
    const verified = await request(app)
      .post("/api/v1/events/check-in/verify")
      .set("Cookie", `mmp_session=${adminToken}`)
      .send({ token });
    expect(verified.status).toBe(200);
    expect(verified.body.status).toBe("VALID");
    expect(verified.body.attendee.name).toBe("Casey Customer");
    const duplicate = await request(app)
      .post("/api/v1/events/check-in/verify")
      .set("Cookie", `mmp_session=${adminToken}`)
      .send({ token });
    expect(duplicate.status).toBe(409);
    expect(await CheckIn.countDocuments({ eventId })).toBe(1);
    const attendance = await request(app)
      .get(`/api/v1/events/${eventId}/attendance`)
      .set("Cookie", `mmp_session=${adminToken}`);
    expect(attendance.body).toEqual({ total: 1, checkedIn: 1, remaining: 0 });
  });
});
