import pino from "pino";
import { env } from "./env.js";

export const logger = pino({
  level: env.nodeEnv === "test" ? "silent" : process.env.LOG_LEVEL ?? "info",
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "password",
      "passwordHash",
      "refreshToken",
      "tokenHash",
    ],
    censor: "[REDACTED]",
  },
});
