import {
  Queue,
  Worker,
  type ConnectionOptions,
  type JobsOptions,
} from "bullmq";
import { Redis } from "ioredis";
import { deliverRegistrationNotification } from "../services/notificationDelivery.js";
import { Notification } from "../models/domain.js";

const redisUrl = process.env.REDIS_URL;
let connection: Redis | undefined;
let notificationQueue: Queue | undefined;
let worker: Worker | undefined;

function getConnection() {
  if (!redisUrl)
    throw new Error(
      "REDIS_URL must be configured before queue operations are used",
    );
  connection ??= new Redis(redisUrl, {
    maxRetriesPerRequest: null,
    lazyConnect: true,
  });
  return connection;
}

export function getNotificationQueue() {
  notificationQueue ??= new Queue("eventora-notifications", {
    connection: getConnection() as unknown as ConnectionOptions,
    defaultJobOptions: {
      attempts: 5,
      backoff: { type: "exponential", delay: 30_000 },
      removeOnComplete: 1000,
      removeOnFail: 5000,
    },
  });
  return notificationQueue;
}

export async function scheduleNotification(
  name: string,
  payload: Record<string, unknown>,
  dueAt: Date,
  options: JobsOptions = {},
) {
  const delay = Math.max(0, dueAt.getTime() - Date.now());
  const id = typeof options.jobId === "string" ? options.jobId : undefined;
  return getNotificationQueue().add(name, payload, {
    ...options,
    jobId: id,
    delay,
  });
}

export function startNotificationWorker() {
  if (!redisUrl || worker) return worker;
  worker = new Worker(
    "eventora-notifications",
    async (job) => {
      if (
        job.name === "registration-confirmation" &&
        typeof job.data.notificationId === "string"
      ) {
        await deliverRegistrationNotification(
          job.data.notificationId,
          job.attemptsMade,
        );
        return;
      }
      throw new Error(`Unsupported notification job type: ${job.name}`);
    },
    {
      connection: getConnection() as unknown as ConnectionOptions,
      concurrency: 10,
    },
  );
  worker.on("failed", async (job, error) => {
    console.error(`Notification job ${job?.id} failed`, error);
    if (
      job?.name === "registration-confirmation" &&
      typeof job.data.notificationId === "string" &&
      job.attemptsMade >= 5
    ) {
      await Notification.updateOne(
        { _id: job.data.notificationId, status: { $ne: "SENT" } },
        {
          $set: { status: "FAILED", failureCode: error.message.slice(0, 180) },
        },
      );
    }
  });
  return worker;
}

export async function dispatchRegistrationNotification(notificationId: string) {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
    await Notification.updateOne(
      { _id: notificationId },
      {
        $set: { status: "FAILED", failureCode: "EMAIL_PROVIDER_NOT_CONFIGURED" },
        $inc: { attempts: 1 },
      },
    );
    return "DISABLED";
  }
  if (!redisUrl) {
    await deliverRegistrationNotification(notificationId, 0, false);
    const notification = await Notification.findById(notificationId)
      .select("status")
      .lean();
    return notification?.status === "SENT" ? "SENT" : "FAILED";
  }
  try {
    await getNotificationQueue().add(
      "registration-confirmation",
      { notificationId },
      { jobId: notificationId },
    );
    return "QUEUED";
  } catch (error) {
    await Notification.updateOne(
      { _id: notificationId },
      {
        $set: { status: "FAILED", failureCode: "QUEUE_UNAVAILABLE" },
        $inc: { attempts: 1 },
      },
    );
    console.error("Could not queue registration email", error);
    return "FAILED";
  }
}

export async function recoverQueuedNotifications() {
  if (!redisUrl) return 0;
  const pending = await Notification.find({
    status: "QUEUED",
    type: "REGISTRATION_CONFIRMED",
  })
    .select("_id")
    .sort({ createdAt: 1 })
    .limit(500)
    .lean();
  for (const notification of pending) {
    await getNotificationQueue().add(
      "registration-confirmation",
      { notificationId: String(notification._id) },
      { jobId: String(notification._id) },
    );
  }
  return pending.length;
}

export async function closeNotificationQueue() {
  await Promise.all([worker?.close(), notificationQueue?.close()]);
  await connection?.quit();
  worker = undefined;
  notificationQueue = undefined;
  connection = undefined;
}
