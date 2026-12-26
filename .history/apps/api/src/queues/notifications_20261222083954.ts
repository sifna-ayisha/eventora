import { Queue, Worker, type ConnectionOptions, type JobsOptions } from "bullmq";
import IORedis from "ioredis";

const redisUrl = process.env.REDIS_URL;
let connection: IORedis | undefined;
let notificationQueue: Queue | undefined;
let worker: Worker | undefined;

function getConnection() {
  if (!redisUrl) throw new Error("REDIS_URL must be configured before queue operations are used");
  connection ??= new IORedis(redisUrl, { maxRetriesPerRequest: null, lazyConnect: true });
  return connection;
}

export function getNotificationQueue() {
  notificationQueue ??= new Queue("makemypass-notifications", { connection: getConnection() as unknown as ConnectionOptions, defaultJobOptions: { attempts: 5, backoff: { type: "exponential", delay: 30_000 }, removeOnComplete: 1000, removeOnFail: 5000 } });
  return notificationQueue;
}

export async function scheduleNotification(name: string, payload: Record<string, unknown>, dueAt: Date, options: JobsOptions = {}) {
  const delay = Math.max(0, dueAt.getTime() - Date.now());
  const id = typeof options.jobId === "string" ? options.jobId : undefined;
  return getNotificationQueue().add(name, payload, { ...options, jobId: id, delay });
}

export function startNotificationWorker() {
  if (!redisUrl || worker) return worker;
  worker = new Worker("makemypass-notifications", async (job) => {
    // Provider delivery is intentionally injected later; do not mark a queued message delivered here.
    console.info(`Notification job ${job.id} is ready for provider delivery`, { type: job.name });
  }, { connection: getConnection() as unknown as ConnectionOptions, concurrency: 10 });
  worker.on("failed", (job, error) => console.error(`Notification job ${job?.id} failed`, error));
  return worker;
}

export async function closeNotificationQueue() {
  await Promise.all([worker?.close(), notificationQueue?.close()]);
  await connection?.quit();
  worker = undefined;
  notificationQueue = undefined;
  connection = undefined;
}
