import "dotenv/config";
import mongoose from "mongoose";
import { Event } from "../models/Event.js";
import { GuestCharge } from "../models/guests.js";
import { Speaker } from "../models/domain.js";

async function main() {
  await mongoose.connect(process.env.MONGODB_URI!);
  console.log("DB:", mongoose.connection.name);
  const events = await Event.find({ name: /Kerala Tech/i })
    .select("_id name slug organizationId status")
    .lean();
  console.log("EVENTS:", JSON.stringify(events, null, 2));
  const guests = await GuestCharge.find()
    .select("_id name organizationId eventId isActive invoiceNumber totalDuePaise amountPaidPaise balanceDuePaise")
    .lean();
  console.log("GUESTS COUNT:", guests.length);
  console.log("FIRST GUEST:", JSON.stringify(guests[0], null, 2));
  const speakers = await Speaker.find({ name: "Arjun Menon" })
    .select("_id name organizationId eventId isPublished")
    .lean();
  console.log("SPEAKERS:", JSON.stringify(speakers, null, 2));
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
