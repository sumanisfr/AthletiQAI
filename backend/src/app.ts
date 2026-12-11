import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { getDatabaseHealth } from "./config/db.js";
import { env } from "./config/env.js";
import { sharedConstants, sportSchemas } from "./config/schemas.js";
import {
  correlationIdMiddleware,
  globalErrorHandler,
  notFoundHandler,
} from "./middleware/errorHandler.js";
import { apiRateLimiter, sanitizeNoSqlMiddleware } from "./middleware/security.js";
import adminRoutes from "./routes/adminRoutes.js";
import athleteRoutes from "./routes/athleteRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import discoveryRoutes from "./routes/discoveryRoutes.js";
import evaluationRoutes from "./routes/evaluationRoutes.js";
import evidenceAndVerificationRoutes from "./routes/evidenceAndVerificationRoutes.js";
import networkingAndOpportunityRoutes from "./routes/networkingAndOpportunityRoutes.js";
import performanceRoutes from "./routes/performanceRoutes.js";
import videoAndReportRoutes from "./routes/videoAndReportRoutes.js";
import { checkAiHealth } from "./services/aiClient.js";
import { okResponse } from "./utils/errors.js";

const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "AthletiQ AI REST API",
    version: "1.0.0",
    description:
      "Explainable AI-Powered Multi-Sport Athlete Performance Analysis and Talent Discovery Platform API.",
  },
  servers: [{ url: "/api/v1" }],
  paths: {
    "/health": { get: { summary: "API, database, and AI service readiness check" } },
    "/schemas": { get: { summary: "Versioned multi-sport schemas and platform constants" } },
    "/auth/register": { post: { summary: "Register an adult user account" } },
    "/auth/login": { post: { summary: "Authenticate and issue access & rotating refresh tokens" } },
    "/auth/refresh": { post: { summary: "Rotate refresh token and issue new access token" } },
    "/auth/me": { get: { summary: "Retrieve authenticated user profile & consents" } },
    "/athletes/me": { get: { summary: "Get athlete profile & dashboard summary" }, patch: { summary: "Update athlete profile" } },
    "/performance": { post: { summary: "Create performance record with sport-specific validation" } },
    "/performance/import": { post: { summary: "Bulk import performance records via CSV" } },
    "/evaluations": { post: { summary: "Run deterministic AI evaluation & explanation" } },
    "/evidence": { post: { summary: "Upload supporting evidence document privately" } },
    "/verifications": { post: { summary: "Request verification" }, get: { summary: "List verification requests" } },
    "/discovery/athletes": { get: { summary: "Search and filter discoverable athletes" } },
    "/discovery/emerging": { get: { summary: "Emerging talent discovery feed" } },
    "/comparisons": { post: { summary: "Compare 2 to 4 athletes within compatible sport/event" } },
    "/videos": { post: { summary: "Upload performance video for CV analysis" } },
    "/reports": { post: { summary: "Generate scouting report snapshot" } },
    "/reports/{id}/download": { get: { summary: "Download scouting report PDF" } },
    "/connections": { post: { summary: "Send connection request" }, get: { summary: "List connections" } },
    "/opportunities": { get: { summary: "Browse open sports opportunities" }, post: { summary: "Publish opportunity" } },
    "/admin/dashboard": { get: { summary: "Admin analytics and moderation overview" } },
  },
};

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.use(correlationIdMiddleware);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );
  app.use(
    cors({
      origin: env.corsOrigin,
      credentials: true,
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "X-CSRF-Token",
        "Idempotency-Key",
        "X-Correlation-Id",
      ],
    })
  );
  app.use(compression());
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(sanitizeNoSqlMiddleware);
  app.use("/api/v1", apiRateLimiter);

  app.get("/api/v1/health", async (_req, res) => {
    const db = getDatabaseHealth();
    const ai = await checkAiHealth();
    res.json(
      okResponse({
        status: db.connected ? "ok" : "degraded",
        api: "ok",
        database: db,
        aiService: ai,
        timestamp: new Date().toISOString(),
      })
    );
  });

  app.get("/api/v1/schemas", (_req, res) => {
    res.json(okResponse({ sportSchemas, constants: sharedConstants }));
  });

  app.use("/api/v1/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.get("/api/v1/openapi.json", (_req, res) => res.json(openApiSpec));

  app.use("/api/v1/auth", authRoutes);
  app.use("/api/v1/athletes", athleteRoutes);
  app.use("/api/v1/performance", performanceRoutes);
  app.use("/api/v1/evaluations", evaluationRoutes);
  app.use("/api/v1", evidenceAndVerificationRoutes);
  app.use("/api/v1/discovery", discoveryRoutes);
  app.use("/api/v1", discoveryRoutes);
  app.use("/api/v1", videoAndReportRoutes);
  app.use("/api/v1", networkingAndOpportunityRoutes);
  app.use("/api/v1/admin", adminRoutes);

  app.use(notFoundHandler);
  app.use(globalErrorHandler);

  return app;
}
