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
  notificationQueue ??= new Queue("makemypass-notifications", {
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
    "makemypass-notifications",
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
  if (!redisUrl) {
    await deliverRegistrationNotification(notificationId, 0, false);
    return "SENT";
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

export async function closeNotificationQueue() {
  await Promise.all([worker?.close(), notificationQueue?.close()]);
  await connection?.quit();
  worker = undefined;
  notificationQueue = undefined;
  connection = undefined;
}
