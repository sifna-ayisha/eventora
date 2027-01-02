import "dotenv/config";
import mongoose from "mongoose";
import { Event } from "../models/Event.js";
import { User } from "../models/User.js";
import { Speaker } from "../models/domain.js";
import { GuestCharge, GuestPayment } from "../models/guests.js";

const SAMPLE_GUESTS = [
  {
    invoiceNumber: "INV-SEED-ANJALI",
    name: "Anjali Menon",
    phone: "9876543210",
    email: "anjali@example.com",
    category: "VIP",
    accompanyingPersons: 1,
    ticketType: "VIP Pass",
    registrationFeePaise: 200000,
    foodChargesPaise: 50000,
    accommodationChargesPaise: 150000,
    transportChargesPaise: 30000,
    specialServiceChargesPaise: 0,
    customChargesPaise: 20000,
    discountPaise: 50000,
    amountPaidPaise: 250000,
    totalDuePaise: 400000,
    balanceDuePaise: 150000,
    paymentStatus: "PARTIALLY_PAID",
  },
  {
    invoiceNumber: "INV-SEED-RAHUL",
    name: "Rahul Nair",
    phone: "",
    email: "",
    category: "GENERAL",
    accompanyingPersons: 0,
    ticketType: "General Pass",
    registrationFeePaise: 50000,
    foodChargesPaise: 0,
    accommodationChargesPaise: 0,
    transportChargesPaise: 0,
    specialServiceChargesPaise: 0,
    customChargesPaise: 0,
    discountPaise: 0,
    amountPaidPaise: 50000,
    totalDuePaise: 50000,
    balanceDuePaise: 0,
    paymentStatus: "PAID",
  },
  {
    invoiceNumber: "INV-SEED-MEERA",
    name: "Meera Thomas",
    phone: "",
    email: "",
    category: "VIP",
    accompanyingPersons: 0,
    ticketType: "VIP Pass",
    registrationFeePaise: 200000,
    foodChargesPaise: 0,
    accommodationChargesPaise: 0,
    transportChargesPaise: 0,
    specialServiceChargesPaise: 0,
    customChargesPaise: 0,
    discountPaise: 0,
    amountPaidPaise: 200000,
    totalDuePaise: 200000,
    balanceDuePaise: 0,
    paymentStatus: "PAID",
  },
  {
    invoiceNumber: "INV-SEED-ARUN",
    name: "Arun Kumar",
    phone: "",
    email: "",
    category: "CORPORATE",
    accompanyingPersons: 0,
    ticketType: "Corporate Pass",
    registrationFeePaise: 150000,
    foodChargesPaise: 0,
    accommodationChargesPaise: 0,
    transportChargesPaise: 0,
    specialServiceChargesPaise: 0,
    customChargesPaise: 0,
    discountPaise: 0,
    amountPaidPaise: 100000,
    totalDuePaise: 150000,
    balanceDuePaise: 50000,
    paymentStatus: "PARTIALLY_PAID",
  },
  {
    invoiceNumber: "INV-SEED-FATHIMA",
    name: "Fathima Ali",
    phone: "",
    email: "",
    category: "SPONSOR",
    accompanyingPersons: 0,
    ticketType: "Sponsor Pass",
    registrationFeePaise: 0,
    foodChargesPaise: 0,
    accommodationChargesPaise: 0,
    transportChargesPaise: 0,
    specialServiceChargesPaise: 0,
    customChargesPaise: 0,
    discountPaise: 0,
    amountPaidPaise: 0,
    totalDuePaise: 0,
    balanceDuePaise: 0,
    paymentStatus: "FREE",
  },
  {
    invoiceNumber: "INV-SEED-JOSEPH",
    name: "Joseph Mathew",
    phone: "",
    email: "",
    category: "COMPLIMENTARY",
    accompanyingPersons: 0,
    ticketType: "Complimentary Pass",
    registrationFeePaise: 0,
    foodChargesPaise: 0,
    accommodationChargesPaise: 0,
    transportChargesPaise: 0,
    specialServiceChargesPaise: 0,
    customChargesPaise: 0,
    discountPaise: 0,
    amountPaidPaise: 0,
    totalDuePaise: 0,
    balanceDuePaise: 0,
    paymentStatus: "COMPLIMENTARY",
  },
  {
    invoiceNumber: "INV-SEED-SNEHA",
    name: "Sneha Raj",
    phone: "",
    email: "",
    category: "FAMILY",
    accompanyingPersons: 0,
    ticketType: "Family Pass",
    registrationFeePaise: 30000,
    foodChargesPaise: 0,
    accommodationChargesPaise: 0,
    transportChargesPaise: 0,
    specialServiceChargesPaise: 0,
    customChargesPaise: 0,
    discountPaise: 0,
    amountPaidPaise: 30000,
    totalDuePaise: 30000,
    balanceDuePaise: 0,
    paymentStatus: "PAID",
  },
] as const;

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error("MONGODB_URI is not set in environment.");
    process.exit(1);
  }
  await mongoose.connect(uri);

  const event = await Event.findOne({
    $or: [
      { slug: "kerala-tech-startup-summit-2027" },
      { name: /Kerala Tech.*Summit 2027/i },
    ],
  }).lean();

  if (!event) {
    console.error(
      "Target event 'Kerala Tech & Startup Summit 2027' was not found. Aborting without creating a new event.",
    );
    await mongoose.disconnect();
    process.exit(1);
  }

  const creator = await User.findOne({ organizationId: event.organizationId })
    .select("_id")
    .lean();
  const actorId = creator?._id || event.createdBy;

  for (const row of SAMPLE_GUESTS) {
    const guest = await GuestCharge.findOneAndUpdate(
      {
        organizationId: event.organizationId,
        eventId: event._id,
        invoiceNumber: row.invoiceNumber,
      },
      {
        $setOnInsert: {
          ...row,
          additionalPersonChargesPaise: 0,
          organizationId: event.organizationId,
          eventId: event._id,
          createdBy: actorId,
          updatedBy: actorId,
          isActive: true,
        },
      },
      { upsert: true, new: true },
    );

    if (row.amountPaidPaise > 0) {
      await GuestPayment.updateOne(
        {
          organizationId: event.organizationId,
          guestChargeId: guest._id,
          receiptNumber: `RCP-SEED-${row.invoiceNumber.replace("INV-SEED-", "")}`,
        },
        {
          $setOnInsert: {
            organizationId: event.organizationId,
            eventId: event._id,
            guestChargeId: guest._id,
            receiptNumber: `RCP-SEED-${row.invoiceNumber.replace("INV-SEED-", "")}`,
            amountPaise: row.amountPaidPaise,
            method: "UPI",
            reference: "DEV_SEED",
            notes: "Initial development seed payment",
            recordedBy: actorId,
          },
        },
        { upsert: true },
      );
    }
  }

  await Speaker.updateOne(
    {
      organizationId: event.organizationId,
      eventId: event._id,
      name: "Arjun Menon",
    },
    {
      $setOnInsert: {
        organizationId: event.organizationId,
        eventId: event._id,
        name: "Arjun Menon",
        role: "SPEAKER",
        designation: "Keynote Speaker",
        biography:
          "Keynote Speaker. Agreed fee: ₹25,000 + Travel: ₹3,000 + Accommodation: ₹2,000 + Other: ₹1,000 = ₹31,000. Advance paid: ₹10,000. Balance payable: ₹21,000 (Partially Paid).",
        topics: ["Keynote", "Startups", "Technology"],
        isPublished: true,
      },
    },
    { upsert: true },
  );

  const guests = await GuestCharge.find({
    organizationId: event.organizationId,
    eventId: event._id,
    isActive: true,
  }).lean();

  const totalDue = guests.reduce((s, g) => s + (Number(g.totalDuePaise) || 0), 0);
  const totalPaid = guests.reduce((s, g) => s + (Number(g.amountPaidPaise) || 0), 0);
  const totalBalance = guests.reduce((s, g) => s + (Number(g.balanceDuePaise) || 0), 0);

  console.log(`Seeded event: ${event.name}`);
  console.log(`Active guests: ${guests.length}`);
  console.log(
    `Totals — Due: ₹${(totalDue / 100).toFixed(2)}, Paid: ₹${(totalPaid / 100).toFixed(2)}, Balance: ₹${(totalBalance / 100).toFixed(2)}`,
  );

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
