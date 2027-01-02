import "dotenv/config";
import mongoose from "mongoose";
import { Event } from "../models/Event.js";
import { EventTeamMember } from "../models/domain.js";

const SAMPLE_STAFF = [
  {
    name: "Kiran Joseph",
    email: "kiran.joseph@eventora.dev",
    role: "EVENT_MANAGER",
    responsibilities: "Overall stage flow & vendor coordination",
  },
  {
    name: "Divya Nair",
    email: "divya.nair@eventora.dev",
    role: "COORDINATOR",
    responsibilities: "Speaker hospitality & registration desk",
  },
  {
    name: "Akhil Menon",
    email: "akhil.menon@eventora.dev",
    role: "CHECK_IN_STAFF",
    responsibilities: "QR ticket scanning & entry gate management",
  },
  {
    name: "Neha Varma",
    email: "neha.varma@eventora.dev",
    role: "VOLUNTEER",
    responsibilities: "Guest guidance & seating assistance",
  },
] as const;

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error("MONGODB_URI is not set.");
    process.exit(1);
  }
  await mongoose.connect(uri);

  const event = await Event.findOne({
    slug: "kerala-tech-startup-summit-2027",
  }).lean();
  if (!event) {
    console.error("Event 'kerala-tech-startup-summit-2027' not found.");
    await mongoose.disconnect();
    process.exit(1);
  }

  for (const member of SAMPLE_STAFF) {
    await EventTeamMember.updateOne(
      {
        organizationId: event.organizationId,
        eventId: event._id,
        email: member.email,
      },
      {
        $setOnInsert: {
          ...member,
          organizationId: event.organizationId,
          eventId: event._id,
          isActive: true,
        },
      },
      { upsert: true },
    );
  }

  const total = await EventTeamMember.countDocuments({
    organizationId: event.organizationId,
    eventId: event._id,
    isActive: true,
  });
  console.log(`Seeded event: ${event.name}`);
  console.log(`Active staff members: ${total}`);

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
