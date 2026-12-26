import { EventRegistration, Notification, Ticket } from "../models/domain.js";
import { User } from "../models/User.js";
import { sendRegistrationConfirmation } from "./email.js";
import { loadTicketDetails } from "./ticketDetails.js";

export async function deliverRegistrationNotification(
  notificationId: string,
  previousAttempts = 0,
  retryEnabled = true,
) {
  const notification = await Notification.findById(notificationId);
  if (
    !notification ||
    notification.status === "SENT" ||
    notification.status === "CANCELLED"
  )
    return;
  try {
    const [user, registration] = await Promise.all([
      User.findOne({
        _id: notification.userId,
        role: "CUSTOMER",
        isActive: true,
      }).select("email"),
      EventRegistration.findOne({
        organizationId: notification.organizationId,
        eventId: notification.eventId,
        customerId: notification.userId,
        status: "CONFIRMED",
      }).select("_id"),
    ]);
    if (!user || !registration)
      throw new Error("REGISTRATION_DELIVERY_DATA_NOT_FOUND");
    const ticket = await Ticket.findOne({
      organizationId: notification.organizationId,
      registrationId: registration._id,
    }).select("_id");
    if (!ticket) throw new Error("REGISTRATION_TICKET_NOT_FOUND");
    const details = await loadTicketDetails(String(ticket._id));
    if (!details) throw new Error("REGISTRATION_TICKET_DETAILS_NOT_FOUND");
    const providerMessageId = await sendRegistrationConfirmation(
      user.email,
      details,
    );
    await Notification.updateOne(
      { _id: notification._id },
      {
        $set: {
          status: "SENT",
          sentAt: new Date(),
          providerMessageId,
          failureCode: "",
        },
        $inc: { attempts: 1 },
      },
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message.slice(0, 180)
        : "EMAIL_DELIVERY_FAILED";
    const nonRetryable =
      message === "EMAIL_PROVIDER_NOT_CONFIGURED" ||
      message.includes("_DATA_NOT_FOUND") ||
      message.includes("_TICKET_NOT_FOUND");
    await Notification.updateOne(
      { _id: notification._id },
      {
        $set: {
          status:
            nonRetryable || !retryEnabled || previousAttempts >= 4
              ? "FAILED"
              : "QUEUED",
          failureCode: message,
        },
        $inc: { attempts: 1 },
      },
    );
    if (nonRetryable || !retryEnabled) return;
    throw error;
  }
}
