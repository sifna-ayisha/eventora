import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import authRoutes from "./routes/auth.js";
import eventRoutes from "./routes/events.js";
import customerRoutes from "./routes/customers.js";
import dashboardRoutes from "./routes/dashboard.js";
import uploadRoutes from "./routes/uploads.js";
import platformRoutes from "./routes/platform.js";
import organizationRoutes from "./routes/organizations.js";
import operationsRoutes from "./routes/operations.js";
import cateringRoutes from "./routes/catering.js";
import guestRoutes from "./routes/guests.js";
import programRoutes from "./routes/programs.js";
import financeRoutes from "./routes/finance.js";
import paymentRoutes from "./routes/payments.js";
import { errorHandler } from "./middleware/errorHandler.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(
    cors({
      origin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
      credentials: true,
    }),
  );
  app.use((req, res, next) => {
    if (
      req.method !== "GET" &&
      req.method !== "HEAD" &&
      req.path.startsWith("/api/v1/") &&
      req.header("origin") &&
      req.header("origin") !==
        (process.env.WEB_ORIGIN ?? "http://localhost:3000")
    ) {
      return res.status(403).json({ error: "Cross-origin request rejected" });
    }
    return next();
  });
  app.use(express.json({ limit: "1mb" }));
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: 120,
      standardHeaders: "draft-8",
      legacyHeaders: false,
    }),
  );
  app.get("/health", (_req, res) =>
    res.json({ status: "ok", service: "eventora-api" }),
  );
  app.use("/api/v1/auth", authRoutes);
  app.use("/api/v1/events", eventRoutes);
  app.use("/api/v1/events", operationsRoutes);
  app.use("/api/v1/events", cateringRoutes);
  app.use("/api/v1/events", guestRoutes);
  app.use("/api/v1/events", programRoutes);
  app.use("/api/v1/events", financeRoutes);
  app.use("/api/v1/payments", paymentRoutes);
  app.use("/api/v1/customers", customerRoutes);
  app.use("/api/v1/dashboard", dashboardRoutes);
  app.use("/api/v1/uploads", uploadRoutes);
  app.use("/api/v1/platform", platformRoutes);
  app.use("/api/v1/organizations", organizationRoutes);
  app.use((_req, res) => res.status(404).json({ error: "Route not found" }));
  app.use(errorHandler);
  return app;
}
