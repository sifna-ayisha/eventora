import "dotenv/config";
import mongoose from "mongoose";
import { z } from "zod";
import { createApp } from "./app.js";
import {
  startNotificationWorker,
  closeNotificationQueue,
  recoverQueuedNotifications,
} from "./queues/notifications.js";
import dotenv from "dotenv";
import path from "node:path";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });
if (!process.env.MONGODB_URI)
  dotenv.config({ path: path.resolve(process.cwd(), "../../.env") });

const environment = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    API_PORT: z.coerce.number().int().positive().default(4000),
    WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
    MONGODB_URI: z.string().min(1),
    JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  })
  .parse(process.env);

const app = createApp();

async function start() {
  await mongoose.connect(environment.MONGODB_URI, {
    autoIndex: environment.NODE_ENV !== "production",
  });
  startNotificationWorker();
  if (process.env.REDIS_URL) await recoverQueuedNotifications();
  const server = app.listen(environment.API_PORT, () =>
    console.info(`Eventora API listening on port ${environment.API_PORT}`),
  );
  const shutdown = async () => {
    server.close();
    await closeNotificationQueue();
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start().catch((error: unknown) => {
  console.error("API startup failed", error);
  process.exitCode = 1;
});
