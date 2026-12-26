import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import mongoose from "mongoose";
import { z } from "zod";
import authRoutes from "./routes/auth.js";
import eventRoutes from "./routes/events.js";
import customerRoutes from "./routes/customers.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { startNotificationWorker, closeNotificationQueue } from "./queues/notifications.js";

const environment = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().int().positive().default(4000),
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  MONGODB_URI: z.string().min(1),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
}).parse(process.env);

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: process.env.WEB_ORIGIN ?? "http://localhost:3000", credentials: true }));
  app.use(express.json({ limit: "1mb" }));
  app.use(rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: "draft-8", legacyHeaders: false }));
  app.get("/health", (_req, res) => res.json({ status: "ok", service: "makemypass-api" }));
  app.use("/api/v1/auth", authRoutes);
  app.use("/api/v1/events", eventRoutes);
  app.use("/api/v1/customers", customerRoutes);
  app.use((_req, res) => res.status(404).json({ error: "Route not found" }));
  app.use(errorHandler);
  return app;
}

const app = createApp();

async function start() {
  await mongoose.connect(environment.MONGODB_URI, { autoIndex: environment.NODE_ENV !== "production" });
  startNotificationWorker();
  const server = app.listen(environment.API_PORT, () => console.info(`MakeMyPass API listening on port ${environment.API_PORT}`));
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
