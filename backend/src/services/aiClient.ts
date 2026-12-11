import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { sportSchemas } from "../config/schemas.js";
import { AppError, ErrorCodes } from "../utils/errors.js";

export interface LocalValidationResult {
  valid: boolean;
  errors: string[];
  derivedMetrics: Record<string, unknown>;
}

export function validateSportMetricsLocal(
  sport: string,
  position: string,
  rawMetrics: Record<string, unknown>
): LocalValidationResult {
  const sportSchema = sportSchemas.sports?.[sport];
  if (!sportSchema) {
    return { valid: false, errors: [`Unsupported sport: ${sport}`], derivedMetrics: {} };
  }
  const validPositions = new Set(
    (sportSchema.positions as Array<{ id: string }>).map((p) => p.id)
  );
  if (!validPositions.has(position)) {
    return {
      valid: false,
      errors: [`Unsupported position/event '${position}' for sport '${sport}'`],
      derivedMetrics: {},
    };
  }

  const errors: string[] = [];
  const derived: Record<string, unknown> = {};
  const metricDefs = new Map<string, Record<string, unknown>>(
    (sportSchema.metrics as Array<Record<string, unknown>>).map((m) => [String(m.key), m])
  );

  for (const [key, val] of Object.entries(rawMetrics)) {
    if (val === undefined || val === null || val === "") continue;
    const def = metricDefs.get(key);
    if (!def) continue;
    if (def.dataType === "string") continue;
    const num = Number(val);
    if (!Number.isFinite(num)) {
      errors.push(`Metric '${key}' must be a valid number`);
      continue;
    }
    if (def.dataType === "integer" && !Number.isInteger(num)) {
      errors.push(`Metric '${key}' must be an integer`);
    }
    if (typeof def.min === "number" && num < def.min) {
      errors.push(`Metric '${key}' (${num}) cannot be less than ${def.min}`);
    }
    if (typeof def.max === "number" && num > def.max) {
      errors.push(`Metric '${key}' (${num}) cannot exceed ${def.max}`);
    }
  }

  if (sport === "cricket") {
    const runs = Number(rawMetrics.runs);
    const balls = Number(rawMetrics.balls_faced);
    const dismissed = Number(rawMetrics.times_dismissed);
    const deliveries = Number(rawMetrics.legal_deliveries);
    const runsConceded = Number(rawMetrics.runs_conceded);
    const wickets = Number(rawMetrics.wickets);

    if (Number.isFinite(runs) && Number.isFinite(dismissed)) {
      derived.batting_average = dismissed > 0 ? runs / dismissed : null;
    }
    if (Number.isFinite(runs) && Number.isFinite(balls)) {
      derived.batting_strike_rate = balls > 0 ? (runs / balls) * 100 : null;
    }
    if (Number.isFinite(deliveries)) {
      const completedOvers = deliveries / 6;
      derived.completed_overs_equivalent = completedOvers;
      derived.overs_display = `${Math.floor(deliveries / 6)}.${deliveries % 6}`;
      if (Number.isFinite(runsConceded)) {
        derived.bowling_economy = completedOvers > 0 ? runsConceded / completedOvers : null;
      }
      if (Number.isFinite(wickets)) {
        derived.bowling_strike_rate = wickets > 0 ? deliveries / wickets : null;
      }
    }
    if (Number.isFinite(runsConceded) && Number.isFinite(wickets)) {
      derived.bowling_average = wickets > 0 ? runsConceded / wickets : null;
    }
  } else if (sport === "football") {
    const att = Number(rawMetrics.passes_attempted);
    const comp = Number(rawMetrics.passes_completed);
    if (Number.isFinite(att) && Number.isFinite(comp)) {
      if (comp > att) {
        errors.push("passes_completed cannot exceed passes_attempted");
      } else {
        derived.passing_accuracy = att > 0 ? (comp / att) * 100 : null;
      }
    }
    const shots = Number(rawMetrics.shots);
    const sot = Number(rawMetrics.shots_on_target);
    if (Number.isFinite(shots) && Number.isFinite(sot) && sot > shots) {
      errors.push("shots_on_target cannot exceed shots");
    }
  } else if (sport === "basketball") {
    const fga = Number(rawMetrics.field_goals_attempted);
    const fgm = Number(rawMetrics.field_goals_made);
    const tpa = Number(rawMetrics.three_pointers_attempted);
    const tpm = Number(rawMetrics.three_pointers_made);
    const fta = Number(rawMetrics.free_throws_attempted);
    const ftm = Number(rawMetrics.free_throws_made);

    if (Number.isFinite(fga) && Number.isFinite(fgm) && fgm > fga) {
      errors.push("field_goals_made cannot exceed field_goals_attempted");
    }
    if (Number.isFinite(tpa) && Number.isFinite(tpm) && tpm > tpa) {
      errors.push("three_pointers_made cannot exceed three_pointers_attempted");
    }
    if (Number.isFinite(fta) && Number.isFinite(ftm) && ftm > fta) {
      errors.push("free_throws_made cannot exceed free_throws_attempted");
    }
    if (Number.isFinite(fga) && Number.isFinite(tpa) && tpa > fga) {
      errors.push("three_pointers_attempted cannot exceed field_goals_attempted");
    }
    if (Number.isFinite(fgm) && Number.isFinite(tpm) && tpm > fgm) {
      errors.push("three_pointers_made cannot exceed field_goals_made");
    }
  } else if (sport === "athletics") {
    const posMeta = (sportSchema.positions as Array<{ id: string; primaryMetric: string }>).find(
      (p) => p.id === position
    );
    if (posMeta) {
      const val = Number(rawMetrics[posMeta.primaryMetric]);
      if (!Number.isFinite(val) || val <= 0) {
        errors.push(`Athletics event '${position}' requires positive '${posMeta.primaryMetric}'`);
      }
    }
  }

  return { valid: errors.length === 0, errors, derivedMetrics: derived };
}

async function callAiService<T>(
  endpoint: string,
  method: "GET" | "POST",
  body?: unknown,
  timeoutMs = env.aiRequestTimeoutMs
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${env.aiServiceUrl}${endpoint}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-AI-Secret": env.aiServiceSharedSecret,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text();
      logger.warn({ status: res.status, endpoint, text }, "AI service returned error");
      throw new AppError(
        503,
        ErrorCodes.AI_SERVICE_UNAVAILABLE,
        "AI evaluation service returned an error; please retry shortly."
      );
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof AppError) throw err;
    logger.warn({ err, endpoint }, "AI service unreachable");
    throw new AppError(
      503,
      ErrorCodes.AI_SERVICE_UNAVAILABLE,
      "AI microservice is temporarily unavailable. Your performance data is saved and can be evaluated once the AI service recovers."
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function checkAiHealth(): Promise<{ healthy: boolean; details?: unknown }> {
  try {
    const data = await callAiService<Record<string, unknown>>("/health", "GET", undefined, 3000);
    return { healthy: true, details: data };
  } catch {
    return { healthy: false };
  }
}

export async function validateRecordWithAi(payload: {
  sport: string;
  position: string;
  metrics: Record<string, unknown>;
  performedAt: string;
  dateOfBirth?: string | null;
  existingRecords: Array<Record<string, unknown>>;
}): Promise<{
  valid: boolean;
  errors: string[];
  enrichedMetrics: Record<string, unknown>;
  anomalyCheck: {
    hasFlags: boolean;
    requiresHumanReview: boolean;
    flags: Array<{ code: string; severity: string; message: string }>;
  };
}> {
  const local = validateSportMetricsLocal(payload.sport, payload.position, payload.metrics);
  if (!local.valid) {
    return {
      valid: false,
      errors: local.errors,
      enrichedMetrics: local.derivedMetrics,
      anomalyCheck: { hasFlags: false, requiresHumanReview: false, flags: [] },
    };
  }
  try {
    return await callAiService("/validate-record", "POST", payload, 5000);
  } catch {
    // Graceful degradation: preserve local strict validation & date check if AI service is down
    const flags: Array<{ code: string; severity: string; message: string }> = [];
    const perfDate = new Date(payload.performedAt);
    if (perfDate > new Date()) {
      flags.push({
        code: "FUTURE_PERFORMANCE_DATE",
        severity: "high",
        message: "Performance date cannot be in the future.",
      });
    }
    if (payload.dateOfBirth && perfDate <= new Date(payload.dateOfBirth)) {
      flags.push({
        code: "DATE_PRECEDES_BIRTH",
        severity: "high",
        message: "Performance date cannot precede athlete date of birth.",
      });
    }
    return {
      valid: true,
      errors: [],
      enrichedMetrics: { ...payload.metrics, ...local.derivedMetrics },
      anomalyCheck: {
        hasFlags: flags.length > 0,
        requiresHumanReview: flags.length > 0,
        flags,
      },
    };
  }
}

export async function evaluateAthleteWithAi(payload: {
  athleteId: string;
  sport: string;
  position: string;
  records: Array<Record<string, unknown>>;
  exposure: Record<string, unknown>;
}): Promise<Record<string, unknown>> {
  return callAiService("/evaluate", "POST", { ...payload, includeMlTrend: true });
}

export async function analyzeVideoWithAi(payload: {
  videoPath: string;
  analysisType: string;
  outputOverlayPath?: string;
}): Promise<Record<string, unknown>> {
  return callAiService("/cv/analyze-video", "POST", payload, 45000);
}

export async function fetchMlModelCard(): Promise<Record<string, unknown>> {
  return callAiService("/ml/model-card", "GET", undefined, 5000);
}
