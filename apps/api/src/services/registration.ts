import { randomUUID } from "node:crypto";
import mongoose, { Types } from "mongoose";
import type { EventRegistrationInput } from "@makemypass/shared";
import { Event } from "../models/Event.js";
import { Organization } from "../models/Organization.js";
import { User } from "../models/User.js";
import { EventRegistration, Notification, Ticket } from "../models/domain.js";
import { generateTicketNumber, issueVerificationToken } from "./tickets.js";

export class RegistrationError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface RegistrationResult {
  registration: { id: string; registrationCode: string };
  ticket: { id: string; ticketNumber: string; categoryName: string; verificationToken: string };
  event: {
    id: string;
    name: string;
    startsAt: Date;
    endsAt: Date;
    timeZone: string;
    venue: string;
  };
  customer: { name: string; email: string };
  organizationName: string;
  notificationId: string;
}

export async function registerCustomer(
  slug: string,
  customerId: string,
  input: EventRegistrationInput,
) {
  const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
  const supportsTransactions = Boolean(hello.setName || hello.msg === "isdbgrid");
  const session = supportsTransactions ? await mongoose.startSession() : undefined;
  try {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      let result: RegistrationResult | undefined;
      let reservation: { organizationId: Types.ObjectId; eventId: Types.ObjectId; categoryId?: Types.ObjectId } | undefined;
      let registrationId: Types.ObjectId | undefined;
      let ticketId: Types.ObjectId | undefined;
      let notificationId: Types.ObjectId | undefined;
      try {
        const createRegistration = async (activeSession?: mongoose.ClientSession) => {
            const event = await Event.findOne({
              slug,
              status: "PUBLISHED",
              visibility: "PUBLIC",
              registrationsEnabled: true,
            }).session(activeSession ?? null);
            if (!event)
              throw new RegistrationError(
                404,
                "This event is not available for registration",
              );
            const now = new Date();
            if (
              (event.registrationOpensAt && event.registrationOpensAt > now) ||
              (event.registrationClosesAt &&
                event.registrationClosesAt <= now) ||
              event.startsAt <= now
            )
              throw new RegistrationError(409, "Registration is not open");
            const customer = await User.findOne({
              _id: customerId,
              role: "CUSTOMER",
              isActive: true,
            })
              .session(activeSession ?? null)
              .select("name email");
            if (!customer)
              throw new RegistrationError(401, "Customer account not found");
            const duplicate = await EventRegistration.exists({
              organizationId: event.organizationId,
              eventId: event._id,
              customerId: customer._id,
              status: { $in: ["CONFIRMED", "WAITLISTED"] },
            }).session(activeSession ?? null);
            if (duplicate)
              throw new RegistrationError(
                409,
                "You are already registered for this event",
              );

            const registrationFields = event.registrationFields as Array<{
              key: string;
              label: string;
              type: string;
              required: boolean;
              options: string[];
            }>;
            const allowedKeys = new Set(
              registrationFields.map((field) => field.key),
            );
            if (Object.keys(input.answers).some((key) => !allowedKeys.has(key)))
              throw new RegistrationError(
                400,
                "Registration includes an unknown form field",
              );
            for (const field of registrationFields) {
              const value = input.answers[field.key];
              if (
                field.required &&
                (value === undefined || value === null || value === "")
              )
                throw new RegistrationError(400, `${field.label} is required`);
              if (value !== undefined && value !== null) {
                if (field.type === "CHECKBOX" && typeof value !== "boolean")
                  throw new RegistrationError(
                    400,
                    `${field.label} must be selected`,
                  );
                if (field.type !== "CHECKBOX" && typeof value !== "string")
                  throw new RegistrationError(
                    400,
                    `${field.label} must be text`,
                  );
                if (typeof value === "string" && value.length > 1000)
                  throw new RegistrationError(
                    400,
                    `${field.label} is too long`,
                  );
                if (
                  field.type === "SELECT" &&
                  !field.options.includes(value as string)
                )
                  throw new RegistrationError(
                    400,
                    `Choose a valid option for ${field.label}`,
                  );
                if (
                  field.type === "EMAIL" &&
                  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value as string)
                )
                  throw new RegistrationError(
                    400,
                    `${field.label} must be a valid email address`,
                  );
              }
            }

            let category: (typeof event.ticketCategories)[number] | undefined;
            if (event.ticketCategories.length) {
              if (!input.ticketCategoryId)
                throw new RegistrationError(400, "Choose a ticket category");
              category = event.ticketCategories.find(
                (item: { _id: Types.ObjectId }) =>
                  String(item._id) === input.ticketCategoryId,
              );
              if (!category)
                throw new RegistrationError(
                  400,
                  "Ticket category is not available",
                );
            } else if (input.ticketCategoryId)
              throw new RegistrationError(
                400,
                "This event has no ticket categories",
              );
            if (
              event.capacity !== undefined &&
              event.registrationCount >= event.capacity
            )
              throw new RegistrationError(409, "This event is full");
            if (
              category?.capacity !== undefined &&
              category.sold >= category.capacity
            )
              throw new RegistrationError(
                409,
                "This ticket category is sold out",
              );
            const currentTicket = category
              ? event.ticketCategories.find(
                  (item: { _id: Types.ObjectId }) =>
                    String(item._id) === String(category._id),
                )
              : undefined;
            if (
              category &&
              currentTicket &&
              currentTicket.sold !== category.sold
            )
              throw new Error("REGISTRATION_CAPACITY_RETRY");

            const eventFilter: Record<string, unknown> = {
              _id: event._id,
              organizationId: event.organizationId,
              status: "PUBLISHED",
              visibility: "PUBLIC",
              registrationsEnabled: true,
              registrationCount:
                event.capacity === undefined
                  ? event.registrationCount
                  : { $eq: event.registrationCount, $lt: event.capacity },
            };
            const increments: Record<string, number> = { registrationCount: 1 };
            if (category) {
              eventFilter.ticketCategories = {
                $elemMatch: {
                  _id: category._id,
                  sold:
                    category.capacity === undefined
                      ? { $eq: category.sold }
                      : { $eq: category.sold, $lt: category.capacity },
                },
              };
              increments["ticketCategories.$.sold"] = 1;
            }
            const reserved = await Event.updateOne(
              eventFilter,
              { $inc: increments },
              activeSession ? { session: activeSession } : undefined,
            );
            if (!reserved.modifiedCount)
              throw new Error("REGISTRATION_CAPACITY_RETRY");
            reservation = { organizationId: event.organizationId, eventId: event._id, ...(category ? { categoryId: category._id } : {}) };

            const registrationCode = `MMP-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`;
            const credential = issueVerificationToken();
            const [registration] = await EventRegistration.create(
              [
                {
                  organizationId: event.organizationId,
                  eventId: event._id,
                  customerId: customer._id,
                  registrationCode,
                  ticketCategoryId: category?._id,
                  answers: input.answers,
                  status: "CONFIRMED",
                },
              ],
              activeSession ? { session: activeSession } : undefined,
            );
            registrationId = registration._id;
            const [ticket] = await Ticket.create(
              [
                {
                  organizationId: event.organizationId,
                  eventId: event._id,
                  registrationId: registration._id,
                  ticketNumber: generateTicketNumber(),
                  verificationTokenHash: credential.tokenHash,
                  verificationTokenEncrypted: credential.tokenEncrypted,
                  categoryName: category?.name ?? "General admission",
                  status: "VALID",
                },
              ],
              activeSession ? { session: activeSession } : undefined,
            );
            ticketId = ticket._id;
            const [notification] = await Notification.create(
              [
                {
                  organizationId: event.organizationId,
                  userId: customer._id,
                  eventId: event._id,
                  type: "REGISTRATION_CONFIRMED",
                  channel: "EMAIL",
                  status: "QUEUED",
                  dedupeKey: `registration:${registration._id}:confirmation`,
                  scheduledAt: now,
                },
              ],
              activeSession ? { session: activeSession } : undefined,
            );
            notificationId = notification._id;
            const organization = await Organization.findById(
              event.organizationId,
            )
              .session(activeSession ?? null)
              .select("name");
            result = {
              registration: { id: String(registration._id), registrationCode },
              ticket: {
                id: String(ticket._id),
                ticketNumber: ticket.ticketNumber,
                categoryName: ticket.categoryName,
                verificationToken: credential.token,
              },
              event: {
                id: String(event._id),
                name: event.name,
                startsAt: event.startsAt,
                endsAt: event.endsAt,
                timeZone: event.timeZone,
                venue: event.venue,
              },
              customer: { name: customer.name, email: customer.email },
              organizationName: organization?.name ?? "Eventora event host",
              notificationId: String(notification._id),
            };
        };
        if (session) {
          await session.withTransaction(
            () => createRegistration(session),
            { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } },
          );
        } else {
          await createRegistration();
        }
        if (!result)
          throw new Error("Registration transaction completed without result");
        return result;
      } catch (error) {
        if (!session && reservation) {
          await Promise.all([
            notificationId ? Notification.deleteOne({ _id: notificationId }) : Promise.resolve(),
            ticketId ? Ticket.deleteOne({ _id: ticketId }) : Promise.resolve(),
            registrationId ? EventRegistration.deleteOne({ _id: registrationId }) : Promise.resolve(),
          ]);
          const rollback: Record<string, number> = { registrationCount: -1 };
          if (reservation.categoryId) rollback["ticketCategories.$.sold"] = -1;
          await Event.updateOne(
            {
              _id: reservation.eventId,
              organizationId: reservation.organizationId,
              ...(reservation.categoryId ? { ticketCategories: { $elemMatch: { _id: reservation.categoryId, sold: { $gt: 0 } } } } : {}),
              registrationCount: { $gt: 0 },
            },
            { $inc: rollback },
          );
        }
        if (error instanceof RegistrationError) throw error;
        if (
          (error as Error).message === "REGISTRATION_CAPACITY_RETRY" &&
          attempt < 4
        )
          continue;
        if ((error as { code?: number }).code === 11000)
          throw new RegistrationError(
            409,
            "You are already registered for this event",
          );
        if ((error as Error).message === "REGISTRATION_CAPACITY_RETRY")
          throw new RegistrationError(
            409,
            "The event filled up while you were registering; please try again",
          );
        throw error;
      }
    }
    throw new RegistrationError(
      409,
      "The event filled up while you were registering; please try again",
    );
  } finally {
    await session?.endSession();
  }
}

export function isObjectId(value: string) {
  return Types.ObjectId.isValid(value);
}
