import dotenv from "dotenv";
import path from "node:path";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });
if (!process.env.MONGODB_URI)
  dotenv.config({ path: path.resolve(process.cwd(), "../../.env") });

import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { Organization } from "../models/Organization.js";
import { OrganizationMembership } from "../models/OrganizationMembership.js";
import { User } from "../models/User.js";

const mongoUri = process.env.MONGODB_URI;
if (!mongoUri) throw new Error("MONGODB_URI is required");
const resolvedMongoUri: string = mongoUri;

async function seed() {
  await mongoose.connect(resolvedMongoUri);

  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "admin123";
  const organizerPassword =
    process.env.SEED_ORGANIZER_PASSWORD || "organizer123";
  const clientPassword = process.env.SEED_CLIENT_PASSWORD || "client123";

  const admin = await upsertUser({
    email: process.env.SEED_ADMIN_EMAIL || "admin@eventora.local",
    name: "Eventora Super Admin",
    password: adminPassword,
    role: "SUPER_ADMIN",
    organizationId: null,
  });

  let organization = await Organization.findOne({
    slug: process.env.SEED_ORGANIZATION_SLUG || "eventora-demo",
  });
  if (!organization) {
    organization = await Organization.create({
      name: process.env.SEED_ORGANIZATION_NAME || "Eventora Demo Organization",
      slug: process.env.SEED_ORGANIZATION_SLUG || "eventora-demo",
      timeZone: "UTC",
      plan: "PROFESSIONAL",
      status: "ACTIVE",
    });
  }

  const organizer = await upsertUser({
    email: process.env.SEED_ORGANIZER_EMAIL || "organizer@eventora.local",
    name: "Demo Organizer",
    password: organizerPassword,
    role: "ORGANIZATION_ADMIN",
    organizationId: organization._id,
  });

  await OrganizationMembership.findOneAndUpdate(
    { organizationId: organization._id, userId: organizer._id },
    {
      $set: { role: "ORGANIZATION_OWNER", permissions: ["*"], isActive: true },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  await upsertUser({
    email: process.env.SEED_CLIENT_EMAIL || "client@eventora.local",
    name: "Demo Client",
    password: clientPassword,
    role: "CUSTOMER",
    organizationId: null,
    phone: process.env.SEED_CLIENT_PHONE || undefined,
  });

  console.log("Eventora development accounts are ready:");
  console.log(`Super Admin: ${admin.email} / ${adminPassword}`);
  console.log(
    `Organizer: ${process.env.SEED_ORGANIZER_EMAIL || "organizer@eventora.local"} / ${organizerPassword}`,
  );
  console.log(
    `Client: ${process.env.SEED_CLIENT_EMAIL || "client@eventora.local"} / ${clientPassword}`,
  );
}

async function upsertUser(input: {
  email: string;
  name: string;
  password: string;
  role: "SUPER_ADMIN" | "ORGANIZATION_ADMIN" | "CUSTOMER";
  organizationId: unknown;
  phone?: string;
}) {
  const passwordHash = await bcrypt.hash(input.password, 12);
  const set: Record<string, unknown> = {
    name: input.name,
    organizationId: input.organizationId,
    passwordHash,
    role: input.role,
    isActive: true,
    emailVerified: true,
  };
  if (input.phone) set.phone = input.phone;
  return User.findOneAndUpdate(
    { email: input.email, role: input.role },
    {
      $set: set,
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).select("_id name email role");
}

seed()
  .catch((error) => {
    console.error("Seed failed", error);
    process.exitCode = 1;
  })
  .finally(async () => mongoose.disconnect());
