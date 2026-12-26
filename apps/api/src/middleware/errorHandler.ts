import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError)
    return res
      .status(400)
      .json({
        error: "Validation failed",
        details: error.issues.map(({ path, message }) => ({
          path: path.join("."),
          message,
        })),
      });
  if (error?.code === 11000)
    return res
      .status(409)
      .json({ error: "A record with those details already exists" });
  console.error("Unhandled API error", error);
  return res.status(500).json({ error: "Internal server error" });
};
