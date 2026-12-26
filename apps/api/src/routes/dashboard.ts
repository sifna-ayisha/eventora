import { Router } from "express";
import {
  allowRoles,
  requireAuth,
  requireOrganization,
  type AuthenticatedRequest,
} from "../middleware/auth.js";
import { Event } from "../models/Event.js";
import { Organization } from "../models/Organization.js";
import {
  CheckIn,
  EventRegistration,
  Expense,
  Ticket,
} from "../models/domain.js";
import { AuditLog } from "../models/domain.js";
import mongoose, { Types } from "mongoose";

const router = Router();
router.use(
  requireAuth,
  requireOrganization,
  allowRoles("SUPER_ADMIN", "ORGANIZATION_ADMIN", "EVENT_MANAGER"),
);

router.get("/summary", async (req: AuthenticatedRequest, res, next) => {
  const organizationId = req.user!.organizationId!;
  try {
    const now = new Date();
    const rangeDays = Math.max(1, Math.min(90, Number(req.query.days) || 30));
    const trendStart = new Date(now);
    trendStart.setUTCDate(trendStart.getUTCDate() - (rangeDays - 1));

    const [
      organization,
      eventCount,
      publishedEvents,
      draftEvents,
      upcomingEvents,
      completedEvents,
      registrations,
      ticketsIssued,
      activeTickets,
      checkedIn,
      expenses,
      upcoming,
      recentRegistrations,
      recentCheckIns,
      trend,
    ] = await Promise.all([
      Organization.findById(organizationId)
        .select("name slug plan logoUrl")
        .lean(),
      Event.countDocuments({ organizationId }),
      Event.countDocuments({ organizationId, status: "PUBLISHED" }),
      Event.countDocuments({ organizationId, status: "DRAFT" }),
      Event.countDocuments({
        organizationId,
        status: "PUBLISHED",
        startsAt: { $gte: now },
      }),
      Event.countDocuments({
        organizationId,
        status: { $in: ["COMPLETED", "CANCELLED"] },
      }),
      EventRegistration.countDocuments({ organizationId, status: "CONFIRMED" }),
      Ticket.countDocuments({ organizationId }),
      Ticket.countDocuments({ organizationId, status: { $in: ["VALID", "USED"] } }),
      CheckIn.countDocuments({ organizationId }),
      Expense.aggregate([
        {
          $match: {
            organizationId: new Types.ObjectId(organizationId),
            status: { $ne: "VOID" },
          },
        },
        { $group: { _id: null, amountMinor: { $sum: "$amountMinor" } } },
      ]),
      Event.find({
        organizationId,
        status: "PUBLISHED",
        startsAt: { $gte: now },
      })
        .sort({ startsAt: 1 })
        .limit(5)
        .select(
          "name category startsAt endsAt venue locationUrl capacity registrationCount bannerUrl",
        )
        .lean(),
      EventRegistration.find({ organizationId })
        .sort({ createdAt: -1 })
        .limit(8)
        .populate("customerId", "name email")
        .populate("eventId", "name")
        .select("registrationCode status createdAt")
        .lean(),
      CheckIn.find({ organizationId })
        .sort({ checkedInAt: -1 })
        .limit(8)
        .populate("scannedBy", "name")
        .populate("eventId", "name")
        .select("checkedInAt")
        .lean(),
      EventRegistration.aggregate([
        {
          $match: {
            organizationId: new Types.ObjectId(organizationId),
            status: "CONFIRMED",
            createdAt: { $gte: trendStart },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$createdAt",
                timezone: "UTC",
              },
            },
            registrations: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const trendMap = new Map(
      trend.map((row: { _id: string; registrations: number }) => [
        row._id,
        row.registrations,
      ]),
    );
    const registrationsTrend = Array.from({ length: rangeDays }, (_, index) => {
      const date = new Date(trendStart);
      date.setUTCDate(trendStart.getUTCDate() + index);
      const key = date.toISOString().slice(0, 10);
      return { date: key, registrations: trendMap.get(key) ?? 0 };
    });

    const activities = recentRegistrations
      .map(
        (row: {
          _id: unknown;
          createdAt: Date;
          registrationCode: string;
          status: string;
          customerId: { name: string } | null;
          eventId: { name: string } | null;
        }) => ({
          id: String(row._id),
          type: "registration",
          title: row.customerId?.name || "Customer",
          detail: `Registered for ${row.eventId?.name || "event"}`,
          status: row.status,
          occurredAt: row.createdAt,
        }),
      )
      .concat(
        recentCheckIns.map(
          (row: {
            _id: unknown;
            checkedInAt: Date;
            scannedBy: { name: string } | null;
            eventId: { name: string } | null;
          }) => ({
            id: String(row._id),
            type: "check-in",
            title: row.scannedBy?.name || "Staff member",
            detail: `Checked in an attendee for ${row.eventId?.name || "event"}`,
            status: "CHECKED_IN",
            occurredAt: row.checkedInAt,
          }),
        ),
      )
      .sort(
        (a: { occurredAt: Date }, b: { occurredAt: Date }) =>
          new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
      )
      .slice(0, 8);

    return res.json({
      workspace: organization,
      metrics: {
        totalEvents: eventCount,
        publishedEvents,
        draftEvents,
        upcomingEvents,
        completedEvents,
        totalRegistrations: registrations,
        ticketsSold: ticketsIssued,
        checkedInAttendees: checkedIn,
        pendingCheckIns: Math.max(0, activeTickets - checkedIn),
        checkInRate: activeTickets
          ? Math.round((checkedIn / activeTickets) * 1000) / 10
          : 0,
        totalExpensesMinor: expenses[0]?.amountMinor ?? 0,
        revenueMinor: 0,
      },
      upcomingEvents: upcoming,
      registrationTrend: registrationsTrend,
      recentActivities: activities,
      configuration: {
        payments: Boolean(process.env.PAYMENT_PROVIDER_KEY),
        email: Boolean(process.env.EMAIL_FROM && process.env.RESEND_API_KEY),
        whatsapp: Boolean(
          process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID,
        ),
        localUploads: true,
      },
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
