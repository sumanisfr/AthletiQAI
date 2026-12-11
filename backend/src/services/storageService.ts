import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "../config/env.js";
import { AppError, ErrorCodes } from "../utils/errors.js";

const EVIDENCE_MIMES = new Set(["application/pdf", "image/png", "image/jpeg"]);
const VIDEO_MIMES = new Set(["video/mp4", "video/quicktime", "video/webm"]);

let s3Client: S3Client | null = null;
function getS3Client(): S3Client {
  if (!s3Client) {
    s3Client = new S3Client({
      region: env.s3Region,
      endpoint: env.s3Endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: env.s3AccessKey,
        secretAccessKey: env.s3SecretKey,
      },
    });
  }
  return s3Client;
}

export function computeSha256(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export function sanitizeFilename(name: string): string {
  const base = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, "_");
  return base.slice(0, 120) || "upload.bin";
}

export function validateMagicBytes(buffer: Buffer, declaredMime: string, kind: "evidence" | "video"): void {
  const allowed = kind === "evidence" ? EVIDENCE_MIMES : VIDEO_MIMES;
  if (!allowed.has(declaredMime)) {
    throw new AppError(
      400,
      ErrorCodes.UPLOAD_VALIDATION_FAILED,
      `Unsupported MIME type '${declaredMime}'`
    );
  }
  if (buffer.length < 12) {
    throw new AppError(400, ErrorCodes.UPLOAD_VALIDATION_FAILED, "Uploaded file is too small or empty");
  }

  const hex = buffer.subarray(0, 16).toString("hex").toLowerCase();
  const ascii4 = buffer.subarray(0, 4).toString("ascii");

  let matches = false;
  if (declaredMime === "application/pdf") {
    matches = ascii4 === "%PDF";
  } else if (declaredMime === "image/png") {
    matches = hex.startsWith("89504e470d0a1a0a");
  } else if (declaredMime === "image/jpeg") {
    matches = hex.startsWith("ffd8ff");
  } else if (declaredMime === "video/mp4" || declaredMime === "video/quicktime") {
    // ISO base media file format: 'ftyp' at byte offset 4
    matches = buffer.subarray(4, 8).toString("ascii") === "ftyp";
  } else if (declaredMime === "video/webm") {
    // EBML header 0x1A45DFA3
    matches = hex.startsWith("1a45dfa3");
  }

  if (!matches) {
    throw new AppError(
      400,
      ErrorCodes.UPLOAD_VALIDATION_FAILED,
      "File signature does not match declared file type"
    );
  }
}

export function resolveSafeLocalPath(storageKey: string): string {
  // Prevent path traversal
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (normalized.includes("..")) {
    throw new AppError(400, ErrorCodes.VALIDATION_ERROR, "Invalid storage key");
  }
  const baseDir = path.resolve(env.localStorageDir);
  const fullPath = path.resolve(baseDir, normalized);
  if (!fullPath.startsWith(baseDir + path.sep) && fullPath !== baseDir) {
    throw new AppError(400, ErrorCodes.VALIDATION_ERROR, "Storage path escape blocked");
  }
  return fullPath;
}

export async function savePrivateObject(
  storageKey: string,
  buffer: Buffer,
  contentType: string
): Promise<string> {
  if (env.storageDriver === "s3") {
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: env.s3Bucket,
        Key: storageKey,
        Body: buffer,
        ContentType: contentType,
      })
    );
    return storageKey;
  }

  const fullPath = resolveSafeLocalPath(storageKey);
  await fs.promises.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.promises.writeFile(fullPath, buffer);
  return storageKey;
}

export async function ensureLocalFileForProcessing(storageKey: string): Promise<string> {
  if (env.storageDriver === "local") {
    return resolveSafeLocalPath(storageKey);
  }
  const client = getS3Client();
  const res = await client.send(
    new GetObjectCommand({ Bucket: env.s3Bucket, Key: storageKey })
  );
  const chunks: Uint8Array[] = [];
  if (res.Body) {
    for await (const chunk of res.Body as AsyncIterable<Uint8Array>) {
      chunks.push(chunk);
    }
  }
  const tmpPath = resolveSafeLocalPath(`tmp/${path.basename(storageKey)}`);
  await fs.promises.mkdir(path.dirname(tmpPath), { recursive: true });
  await fs.promises.writeFile(tmpPath, Buffer.concat(chunks));
  return tmpPath;
}

export function createSignedMediaToken(storageKey: string, ttlSeconds = 300): string {
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${storageKey}|${expiresAt}`;
  const sig = crypto
    .createHmac("sha256", env.mediaSigningSecret)
    .update(payload)
    .digest("hex");
  return Buffer.from(`${payload}|${sig}`, "utf-8").toString("base64url");
}

export function verifySignedMediaToken(token: string): { storageKey: string } {
  let decoded: string;
  try {
    decoded = Buffer.from(token, "base64url").toString("utf-8");
  } catch {
    throw new AppError(403, ErrorCodes.FORBIDDEN, "Malformed signed media token");
  }
  const parts = decoded.split("|");
  if (parts.length !== 3) {
    throw new AppError(403, ErrorCodes.FORBIDDEN, "Invalid signed media token");
  }
  const [storageKey, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Math.floor(Date.now() / 1000) > exp) {
    throw new AppError(403, ErrorCodes.FORBIDDEN, "Signed media URL has expired");
  }
  const expected = crypto
    .createHmac("sha256", env.mediaSigningSecret)
    .update(`${storageKey}|${expStr}`)
    .digest("hex");
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    throw new AppError(403, ErrorCodes.FORBIDDEN, "Invalid signed media signature");
  }
  return { storageKey };
}

export async function getSignedDownloadUrl(
  storageKey: string,
  ttlSeconds = 300
): Promise<string> {
  if (env.storageDriver === "s3") {
    const client = getS3Client();
    const cmd = new GetObjectCommand({ Bucket: env.s3Bucket, Key: storageKey });
    return getSignedUrl(client, cmd, { expiresIn: ttlSeconds });
  }
  const token = createSignedMediaToken(storageKey, ttlSeconds);
  return `/api/v1/media/signed/${token}`;
}
