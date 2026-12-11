import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { AppError, ErrorCodes } from "../utils/errors.js";

declare global {
  namespace Express {
    interface Request {
      correlationId?: string;
    }
  }
}

export function correlationIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header("x-correlation-id");
  const cid = incoming && incoming.length <= 64 ? incoming : crypto.randomUUID();
  req.correlationId = cid;
  res.setHeader("X-Correlation-Id", cid);
  next();
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: {
      code: ErrorCodes.NOT_FOUND,
      message: `Route ${req.method} ${req.originalUrl} not found`,
      correlationId: req.correlationId,
    },
  });
}

export function globalErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const correlationId = req.correlationId ?? crypto.randomUUID();

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
        correlationId,
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCodes.VALIDATION_ERROR,
        message: "Input validation failed",
        details: err.errors.map((e) => ({
          path: e.path.join("."),
          message: e.message,
        })),
        correlationId,
      },
    });
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCodes.VALIDATION_ERROR,
        message: `Invalid identifier format for '${err.path}'`,
        correlationId,
      },
    });
    return;
  }

  if (err instanceof mongoose.Error.ValidationError) {
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCodes.VALIDATION_ERROR,
        message: "Database schema validation failed",
        details: Object.values(err.errors).map((e) => ({
          path: e.path,
          message: e.message,
        })),
        correlationId,
      },
    });
    return;
  }

  // Handle Mongo duplicate key
  if (typeof err === "object" && err !== null && "code" in err && (err as { code: number }).code === 11000) {
    res.status(409).json({
      success: false,
      error: {
        code: ErrorCodes.CONFLICT,
        message: "A record with this unique value already exists",
        correlationId,
      },
    });
    return;
  }

  // Handle Multer errors cleanly
  if (typeof err === "object" && err !== null && "name" in err && (err as { name: string }).name === "MulterError") {
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCodes.UPLOAD_VALIDATION_FAILED,
        message: "message" in err ? String((err as { message: unknown }).message) : "File upload failed",
        correlationId,
      },
    });
    return;
  }

  logger.error({ err, correlationId, path: req.originalUrl }, "Unhandled server error");
  res.status(500).json({
    success: false,
    error: {
      code: ErrorCodes.INTERNAL_ERROR,
      message:
        env.nodeEnv === "development" && err instanceof Error
          ? err.message
          : "An unexpected internal error occurred",
      correlationId,
    },
  });
}
