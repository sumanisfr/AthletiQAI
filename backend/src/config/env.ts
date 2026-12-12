import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootEnv = path.resolve(__dirname, "../../../.env");
dotenv.config({ path: rootEnv });
dotenv.config();

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  appName: process.env.APP_NAME ?? "AthletiQ AI",
  appUrl: process.env.APP_URL ?? "http://localhost:5173",
  apiPort: Number(process.env.PORT ?? process.env.API_PORT ?? 4000),
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:5173",

  useInMemoryDb: process.env.USE_IN_MEMORY_DB === "true",
  mongodbUri: process.env.MONGODB_URI ?? "mongodb://localhost:27017/athletiq_ai",

  queueDriver: process.env.QUEUE_DRIVER ?? "inline",
  redisUrl: process.env.REDIS_URL ?? "redis://localhost:6379",

  storageDriver: process.env.STORAGE_DRIVER ?? "local",
  localStorageDir: path.resolve(__dirname, "../../.storage"),
  s3Endpoint: process.env.S3_ENDPOINT ?? "http://localhost:9000",
  s3Bucket: process.env.S3_BUCKET ?? "athletiq-private-media",
  s3AccessKey: process.env.S3_ACCESS_KEY ?? "minioadmin",
  s3SecretKey: process.env.S3_SECRET_KEY ?? "minioadmin123",
  s3Region: process.env.S3_REGION ?? "ap-south-1",
  mediaSigningSecret:
    process.env.MEDIA_SIGNING_SECRET ?? "dev-media-signing-secret-at-least-32-chars",

  jwtAccessSecret:
    process.env.JWT_ACCESS_SECRET ?? "dev-access-secret-replace-in-prod-min-32-chars",
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET ?? "dev-refresh-secret-replace-in-prod-min-32-chars",
  jwtAccessTtl: process.env.JWT_ACCESS_TTL ?? "15m",
  jwtRefreshTtlDays: Number(process.env.JWT_REFRESH_TTL_DAYS ?? 7),
  csrfSecret: process.env.CSRF_SECRET ?? "dev-csrf-secret-replace-in-prod-32chars",

  aiServiceUrl: process.env.AI_SERVICE_URL ?? "http://localhost:8000",
  aiServiceSharedSecret:
    process.env.AI_SERVICE_SHARED_SECRET ?? "replace-with-internal-ai-service-secret",
  aiRequestTimeoutMs: Number(process.env.AI_REQUEST_TIMEOUT_MS ?? 15000),

  enableDemoAccounts:
    process.env.NODE_ENV !== "production" && process.env.ENABLE_DEMO_ACCOUNTS === "true",
  allowDemoSeed:
    process.env.NODE_ENV !== "production" && process.env.ALLOW_DEMO_SEED === "true",
  demoSeedPassword: process.env.DEMO_SEED_PASSWORD ?? "DemoPass@2026!",

  maxUploadSizeMb: Number(process.env.MAX_UPLOAD_SIZE_MB ?? 50),
  maxVideoDurationSec: Number(process.env.MAX_VIDEO_DURATION_SEC ?? 60),
};
