import type { NextFunction, Request, Response } from "express";
import rateLimit from "express-rate-limit";
import { env } from "../config/env.js";
import { AppError, ErrorCodes } from "../utils/errors.js";

function sanitizeValue(val: unknown): unknown {
  if (Array.isArray(val)) {
    return val.map(sanitizeValue);
  }
  if (val !== null && typeof val === "object") {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      // Strip MongoDB operator keys starting with '$' or containing '.'
      if (k.startsWith("$") || k.includes(".")) {
        continue;
      }
      clean[k] = sanitizeValue(v);
    }
    return clean;
  }
  return val;
}

export function sanitizeNoSqlMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (req.body && typeof req.body === "object") {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === "object") {
    const cleaned = sanitizeValue(req.query) as Record<string, unknown>;
    for (const key of Object.keys(req.query)) {
      if (!(key in cleaned)) {
        delete req.query[key];
      }
    }
  }
  next();
}

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.nodeEnv === "test" ? 500 : 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: ErrorCodes.RATE_LIMITED,
      message: "Too many authentication attempts. Please try again later.",
    },
  },
});

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.nodeEnv === "test" ? 2000 : 240,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: ErrorCodes.RATE_LIMITED,
      message: "Rate limit exceeded. Please slow down.",
    },
  },
});

export const messagingRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.nodeEnv === "test" ? 500 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: ErrorCodes.RATE_LIMITED,
      message: "Too many messages sent in a short time.",
    },
  },
});

/**
 * Verifies CSRF double-submit token or same-origin header when cookie-authenticated
 * refresh/logout routes are invoked from a browser.
 */
export function verifyCsrfForCookieRoutes(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const hasRefreshCookie = Boolean(req.cookies?.athletiq_refresh);
  if (!hasRefreshCookie) {
    return next();
  }
  const origin = req.header("origin");
  if (origin && !origin.startsWith(env.corsOrigin) && !origin.startsWith("http://localhost")) {
    next(new AppError(403, ErrorCodes.FORBIDDEN, "CSRF origin check failed"));
    return;
  }
  const csrfCookie = req.cookies?.athletiq_csrf;
  const csrfHeader = req.header("x-csrf-token");
  if (csrfCookie && csrfHeader && csrfCookie !== csrfHeader) {
    next(new AppError(403, ErrorCodes.FORBIDDEN, "Invalid CSRF token"));
    return;
  }
  next();
}
