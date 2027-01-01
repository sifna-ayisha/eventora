import { Router } from "express";
import { z } from "zod";
import {
  allowRoles,
  requireAuth,
  requireOrganization,
  type AuthenticatedRequest,
} from "../middleware/auth.js";
import { Event } from "../models/Event.js";
import {
  AuditLog,
  EventResource,
  EventTeamMember,
  EventVenue,
  Expense,
  Program,
  ResourceAssignment,
  Speaker,
  Task,
} from "../models/domain.js";

const router = Router();
router.use(requireAuth, requireOrganization);

const editableRoles = ["ORGANIZATION_ADMIN", "EVENT_MANAGER"] as const;

async function getTenantEvent(req: AuthenticatedRequest) {
  return Event.findOne({
    _id: req.params.id,
    organizationId: req.user!.organizationId,
  });
}

// --- Stage 3: Sessions / Agenda ---
const sessionSchema = z.object({
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().max(4000).optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  stage: z.string().trim().max(120).optional(),
  speakerIds: z.array(z.string()).optional(),
  order: z.number().int().min(0).optional(),
});

router.get("/:id/sessions", async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await getTenantEvent(req);
    if (!event) return res.status(404).json({ error: "Event not found" });
    const sessions = await Program.find({
      organizationId: req.user!.organizationId,
      eventId: event._id,
    })
      .populate("speakerIds", "name role designation photoUrl")
      .sort({ startsAt: 1, order: 1 })
      .lean();
    return res.json({ sessions });
  } catch (error) {
    return next(error);
  }
});

router.post(
  "/:id/sessions",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = sessionSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await getTenantEvent(req);
      if (!event) return res.status(404).json({ error: "Event not found" });
      const startsAt = new Date(parsed.data.startsAt);
      const endsAt = new Date(parsed.data.endsAt);
      if (endsAt <= startsAt) {
        return res.status(400).json({ error: "End time must be after start time" });
      }
      if (parsed.data.stage) {
        const overlap = await Program.exists({
          organizationId: req.user!.organizationId,
          eventId: event._id,
          stage: parsed.data.stage,
          startsAt: { $lt: endsAt },
          endsAt: { $gt: startsAt },
        });
        if (overlap) {
          return res.status(409).json({ error: "Stage/room already has an overlapping session" });
        }
      }
      const session = await Program.create({
        ...parsed.data,
        startsAt,
        endsAt,
        organizationId: req.user!.organizationId,
        eventId: event._id,
      });
      return res.status(201).json({ session });
    } catch (error) {
      return next(error);
    }
  },
);

router.delete(
  "/:id/sessions/:sessionId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const event = await getTenantEvent(req);
      if (!event) return res.status(404).json({ error: "Event not found" });
      const deleted = await Program.findOneAndDelete({
        _id: req.params.sessionId,
        organizationId: req.user!.organizationId,
        eventId: event._id,
      });
      if (!deleted) return res.status(404).json({ error: "Session not found" });
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  },
);

// --- Stage 4: Team & Staff ---
const teamSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254),
  role: z.enum(["EVENT_MANAGER", "COORDINATOR", "VOLUNTEER", "CHECK_IN_STAFF", "FINANCE_MANAGER"]),
  responsibilities: z.string().trim().max(500).optional(),
  isActive: z.boolean().optional(),
});

router.get("/:id/team", async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await getTenantEvent(req);
    if (!event) return res.status(404).json({ error: "Event not found" });
    const members = await EventTeamMember.find({
      organizationId: req.user!.organizationId,
      eventId: event._id,
    })
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ members });
  } catch (error) {
    return next(error);
  }
});

router.post(
  "/:id/team",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = teamSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await getTenantEvent(req);
      if (!event) return res.status(404).json({ error: "Event not found" });
      const member = await EventTeamMember.create({
        ...parsed.data,
        organizationId: req.user!.organizationId,
        eventId: event._id,
      });
      return res.status(201).json({ member });
    } catch (error) {
      return next(error);
    }
  },
);

router.patch(
  "/:id/team/:memberId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = teamSchema.partial().safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await getTenantEvent(req);
      if (!event) return res.status(404).json({ error: "Event not found" });
      const member = await EventTeamMember.findOneAndUpdate(
        {
          _id: req.params.memberId,
          organizationId: req.user!.organizationId,
          eventId: event._id,
        },
        { $set: parsed.data },
        { new: true },
      );
      if (!member) return res.status(404).json({ error: "Team member not found" });
      return res.json({ member });
    } catch (error) {
      return next(error);
    }
  },
);

router.delete(
  "/:id/team/:memberId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const event = await getTenantEvent(req);
      if (!event) return res.status(404).json({ error: "Event not found" });
      const deleted = await EventTeamMember.findOneAndDelete({
        _id: req.params.memberId,
        organizationId: req.user!.organizationId,
        eventId: event._id,
      });
      if (!deleted) return res.status(404).json({ error: "Team member not found" });
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  },
);

// --- Stage 5: Tasks ---
const taskSchema = z.object({
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().max(4000).optional(),
  status: z.enum(["TODO", "IN_PROGRESS", "COMPLETED", "CANCELLED"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  dueAt: z.string().datetime().optional(),
});

router.get("/:id/tasks", async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await getTenantEvent(req);
    if (!event) return res.status(404).json({ error: "Event not found" });
    const tasks = await Task.find({
      organizationId: req.user!.organizationId,
      eventId: event._id,
    })
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ tasks });
  } catch (error) {
    return next(error);
  }
});

router.post(
  "/:id/tasks",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = taskSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await getTenantEvent(req);
      if (!event) return res.status(404).json({ error: "Event not found" });
      const task = await Task.create({
        ...parsed.data,
        ...(parsed.data.dueAt ? { dueAt: new Date(parsed.data.dueAt) } : {}),
        organizationId: req.user!.organizationId,
        eventId: event._id,
      });
      return res.status(201).json({ task });
    } catch (error) {
      return next(error);
    }
  },
);

router.patch(
  "/:id/tasks/:taskId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = taskSchema.partial().safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await getTenantEvent(req);
      if (!event) return res.status(404).json({ error: "Event not found" });
      const task = await Task.findOneAndUpdate(
        {
          _id: req.params.taskId,
          organizationId: req.user!.organizationId,
          eventId: event._id,
        },
        {
          $set: {
            ...parsed.data,
            ...(parsed.data.dueAt ? { dueAt: new Date(parsed.data.dueAt) } : {}),
          },
        },
        { new: true },
      );
      if (!task) return res.status(404).json({ error: "Task not found" });
      return res.json({ task });
    } catch (error) {
      return next(error);
    }
  },
);

router.delete(
  "/:id/tasks/:taskId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const event = await getTenantEvent(req);
      if (!event) return res.status(404).json({ error: "Event not found" });
      const deleted = await Task.findOneAndDelete({
        _id: req.params.taskId,
        organizationId: req.user!.organizationId,
        eventId: event._id,
      });
      if (!deleted) return res.status(404).json({ error: "Task not found" });
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  },
);

// --- Stage 6: Budget & Expenses ---
const expenseSchema = z.object({
  title: z.string().trim().min(1).max(180),
  category: z.string().trim().min(1).max(80),
  amount: z.number().min(0),
  vendor: z.string().trim().max(160).optional(),
  status: z.enum(["PENDING", "PAID", "REJECTED"]).optional(),
  notes: z.string().trim().max(1000).optional(),
  incurredAt: z.string().datetime().optional(),
});

router.get("/:id/expenses", async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await getTenantEvent(req);
    if (!event) return res.status(404).json({ error: "Event not found" });
    const expenses = await Expense.find({
      organizationId: req.user!.organizationId,
      eventId: event._id,
    })
      .sort({ createdAt: -1 })
      .lean();
    const totalSpent = expenses
      .filter((e) => e.status !== "REJECTED")
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    return res.json({ expenses, totalSpent });
  } catch (error) {
    return next(error);
  }
});

router.post(
  "/:id/expenses",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = expenseSchema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await getTenantEvent(req);
      if (!event) return res.status(404).json({ error: "Event not found" });
      const expense = await Expense.create({
        ...parsed.data,
        ...(parsed.data.incurredAt ? { incurredAt: new Date(parsed.data.incurredAt) } : {}),
        organizationId: req.user!.organizationId,
        eventId: event._id,
      });
      await AuditLog.create({
        organizationId: req.user!.organizationId,
        actorId: req.user!.id,
        action: "expense.created",
        entityType: "Expense",
        entityId: expense._id,
        metadata: { eventId: event._id, amount: expense.amount },
      });
      return res.status(201).json({ expense });
    } catch (error) {
      return next(error);
    }
  },
);

router.patch(
  "/:id/expenses/:expenseId",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = expenseSchema.partial().safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await getTenantEvent(req);
      if (!event) return res.status(404).json({ error: "Event not found" });
      const expense = await Expense.findOneAndUpdate(
        {
          _id: req.params.expenseId,
          organizationId: req.user!.organizationId,
          eventId: event._id,
        },
        { $set: parsed.data },
        { new: true },
      );
      if (!expense) return res.status(404).json({ error: "Expense not found" });
      return res.json({ expense });
    } catch (error) {
      return next(error);
    }
  },
);

// --- Stage 7: Venues & Resources ---
router.get("/:id/resources", async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await getTenantEvent(req);
    if (!event) return res.status(404).json({ error: "Event not found" });
    const [venues, resources, assignments] = await Promise.all([
      EventVenue.find({ organizationId: req.user!.organizationId, eventId: event._id }).lean(),
      EventResource.find({ organizationId: req.user!.organizationId, eventId: event._id }).lean(),
      ResourceAssignment.find({ organizationId: req.user!.organizationId, eventId: event._id })
        .populate("resourceId", "name category")
        .populate("sessionId", "title startsAt endsAt")
        .lean(),
    ]);
    return res.json({ venues, resources, assignments });
  } catch (error) {
    return next(error);
  }
});

router.post(
  "/:id/resources",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(120),
        category: z.enum(["EQUIPMENT", "PROJECTOR", "MICROPHONE", "FURNITURE", "LIGHTING", "OTHER"]).optional(),
        quantity: z.number().int().min(1).optional(),
        notes: z.string().trim().max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await getTenantEvent(req);
      if (!event) return res.status(404).json({ error: "Event not found" });
      const resource = await EventResource.create({
        ...parsed.data,
        organizationId: req.user!.organizationId,
        eventId: event._id,
      });
      return res.status(201).json({ resource });
    } catch (error) {
      return next(error);
    }
  },
);

router.post(
  "/:id/resource-assignments",
  allowRoles(...editableRoles),
  async (req: AuthenticatedRequest, res, next) => {
    const parsed = z
      .object({
        resourceId: z.string(),
        sessionId: z.string(),
        quantity: z.number().int().min(1).default(1),
        notes: z.string().trim().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    try {
      const event = await getTenantEvent(req);
      if (!event) return res.status(404).json({ error: "Event not found" });
      const resource = await EventResource.findOne({
        _id: parsed.data.resourceId,
        organizationId: req.user!.organizationId,
        eventId: event._id,
      });
      if (!resource) return res.status(404).json({ error: "Resource not found" });
      const existing = await ResourceAssignment.find({
        organizationId: req.user!.organizationId,
        eventId: event._id,
        resourceId: resource._id,
      }).lean();
      const allocated = existing.reduce((sum, a) => sum + Number(a.quantity || 0), 0);
      if (allocated + parsed.data.quantity > resource.quantity) {
        return res.status(409).json({ error: "Resource quantity exceeded" });
      }
      const assignment = await ResourceAssignment.create({
        ...parsed.data,
        organizationId: req.user!.organizationId,
        eventId: event._id,
      });
      return res.status(201).json({ assignment });
    } catch (error) {
      return next(error);
    }
  },
);

// --- Stage 9: Operational Reports ---
router.get("/:id/reports", async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await getTenantEvent(req);
    if (!event) return res.status(404).json({ error: "Event not found" });
    const [speakers, sessions, team, tasks, expenses] = await Promise.all([
      Speaker.find({ organizationId: req.user!.organizationId, eventId: event._id }).lean(),
      Program.find({ organizationId: req.user!.organizationId, eventId: event._id }).lean(),
      EventTeamMember.find({ organizationId: req.user!.organizationId, eventId: event._id }).lean(),
      Task.find({ organizationId: req.user!.organizationId, eventId: event._id }).lean(),
      Expense.find({ organizationId: req.user!.organizationId, eventId: event._id }).lean(),
    ]);
    return res.json({
      summary: {
        speakers: speakers.length,
        sessions: sessions.length,
        teamMembers: team.length,
        tasksTotal: tasks.length,
        tasksCompleted: tasks.filter((t) => t.status === "COMPLETED").length,
        expensesTotal: expenses
          .filter((e) => e.status !== "REJECTED")
          .reduce((sum, e) => sum + Number(e.amount || 0), 0),
      },
      speakers,
      sessions,
      team,
      tasks,
      expenses,
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
