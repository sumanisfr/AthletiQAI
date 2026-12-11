import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveSharedPath(fileName: string): string {
  const candidates = [
    path.resolve(__dirname, "../../../shared", fileName),
    path.resolve(process.cwd(), "shared", fileName),
    path.resolve(process.cwd(), "../shared", fileName),
    path.resolve("/app/shared", fileName),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(`Shared config file not found: ${fileName}`);
}

export const sharedConstants = JSON.parse(
  fs.readFileSync(resolveSharedPath("constants.json"), "utf-8")
);

export const sportSchemas = JSON.parse(
  fs.readFileSync(resolveSharedPath("sport-schemas.json"), "utf-8")
);
