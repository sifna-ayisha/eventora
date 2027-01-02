import "dotenv/config";
import mongoose from "mongoose";
import { Event } from "../models/Event.js";
import { EventResource, Expense } from "../models/domain.js";

const SAMPLE_EXPENSES = [
  {
    category: "Venue",
    description: "Main Auditorium & Breakout Hall Booking",
    amountMinor: 4000000, // ₹40,000
    currency: "INR",
    status: "PAID",
  },
  {
    category: "Catering",
    description: "Lunch & Refreshment Advance",
    amountMinor: 2500000, // ₹25,000
    currency: "INR",
    status: "PENDING",
  },
  {
    category: "Marketing",
    description: "Social Media & Event Promotion",
    amountMinor: 1500000, // ₹15,000
    currency: "INR",
    status: "PAID",
  },
] as const;

const SAMPLE_RESOURCES = [
  {
    name: "Wireless Microphone Set",
    category: "MICROPHONE",
    quantity: 6,
    notes: "4 handheld + 2 lapel mics for main stage",
  },
  {
    name: "4K Stage Projector",
    category: "PROJECTOR",
    quantity: 2,
    notes: "Main auditorium & workshop hall",
  },
  {
    name: "Banquet Round Tables",
    category: "FURNITURE",
    quantity: 20,
    notes: "8 seats per table",
  },
  {
    name: "LED Stage Wash Lights",
    category: "LIGHTING",
    quantity: 12,
    notes: "RGBW stage truss lighting",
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

  for (const ex of SAMPLE_EXPENSES) {
    await Expense.updateOne(
      {
        organizationId: event.organizationId,
        eventId: event._id,
        description: ex.description,
      },
      {
        $setOnInsert: {
          ...ex,
          organizationId: event.organizationId,
          eventId: event._id,
          paidAt: ex.status === "PAID" ? new Date() : undefined,
        },
      },
      { upsert: true },
    );
  }

  for (const r of SAMPLE_RESOURCES) {
    await EventResource.updateOne(
      {
        organizationId: event.organizationId,
        eventId: event._id,
        name: r.name,
      },
      {
        $setOnInsert: {
          ...r,
          organizationId: event.organizationId,
          eventId: event._id,
        },
      },
      { upsert: true },
    );
  }

  const [expenseCount, resourceCount] = await Promise.all([
    Expense.countDocuments({ organizationId: event.organizationId, eventId: event._id }),
    EventResource.countDocuments({ organizationId: event.organizationId, eventId: event._id }),
  ]);
  console.log(`Seeded event: ${event.name}`);
  console.log(`Expenses: ${expenseCount}, Resources: ${resourceCount}`);

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
