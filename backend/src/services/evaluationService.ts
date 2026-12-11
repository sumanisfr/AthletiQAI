import { AthleteProfileModel } from "../models/Profiles.js";
import { AiEvaluationModel, PerformanceRecordModel } from "../models/Performance.js";
import { evaluateAthleteWithAi } from "./aiClient.js";

export async function runAndPersistEvaluation(params: {
  athleteId: string;
  userId: string;
  sport: string;
  position: string;
}) {
  const athlete = await AthleteProfileModel.findById(params.athleteId);
  if (!athlete) {
    throw new Error("Athlete profile not found");
  }

  const records = await PerformanceRecordModel.find({
    athleteId: params.athleteId,
    sport: params.sport,
    position: params.position,
    recordStatus: { $ne: "archived" },
  })
    .sort({ performedAt: 1 })
    .lean();

  const aiPayload = {
    athleteId: params.athleteId,
    sport: params.sport,
    position: params.position,
    records: records.map((r) => ({
      id: r._id.toString(),
      sport: r.sport,
      position: r.position,
      performedAt: r.performedAt.toISOString(),
      metrics: r.metrics,
      version: r.version,
      status: r.recordStatus,
      verificationCategory: r.verificationCategory,
      verificationStatus: r.verificationStatus,
    })),
    exposure: athlete.exposure ?? { selfReportedExposure: "unknown" },
  };

  const result = await evaluateAthleteWithAi(aiPayload);
  const evaluation = result.evaluation as Record<string, unknown>;
  const explanation = result.explanation as Record<string, unknown>;
  const emerging = result.emergingClassification as Record<string, unknown>;
  const mlTrend = result.mlTrendPrediction as Record<string, unknown>;

  const savedEval = await AiEvaluationModel.create({
    athleteId: athlete._id,
    userId: athlete.userId,
    sport: params.sport,
    position: params.position,
    status: evaluation.status as "complete" | "provisional" | "insufficient_data",
    performanceScore: (evaluation.performanceScore as number | null) ?? null,
    consistencyScore: (evaluation.consistencyScore as number | null) ?? null,
    improvementScore: (evaluation.improvementScore as number | null) ?? null,
    talentDiscoveryScore: (evaluation.talentDiscoveryScore as number | null) ?? null,
    confidence: evaluation.confidence as {
      level: "Low" | "Moderate" | "High";
      score: number;
      reasons: string[];
    },
    metricContributions: (evaluation.metricContributions as Array<Record<string, unknown>>) ?? [],
    sessionHistory: (evaluation.sessionHistory as Array<Record<string, unknown>>) ?? [],
    improvementDetails: (evaluation.improvementDetails as Record<string, unknown>) ?? {},
    consistencyDetails: (evaluation.consistencyDetails as Record<string, unknown>) ?? {},
    explanation,
    emergingClassification: emerging,
    mlTrendPrediction: mlTrend,
    formulaVersion: String(evaluation.formulaVersion ?? "1.0.0"),
    benchmarkVersion: String(evaluation.benchmarkVersion ?? "2026.1-demo"),
    modelVersion: mlTrend?.available ? String(mlTrend.modelVersion ?? "") : null,
    inputRecordVersions:
      (evaluation.inputRecordVersions as Array<{ recordId: string; version: number }>) ?? [],
    outdated: false,
    evaluatedAt: new Date(),
  });

  // Mark dependent records up-to-date
  await PerformanceRecordModel.updateMany(
    { athleteId: athlete._id, sport: params.sport, position: params.position },
    { $set: { evaluationOutdated: false } }
  );

  const allRecords = await PerformanceRecordModel.find({
    athleteId: athlete._id,
    recordStatus: { $ne: "archived" },
  })
    .select("verificationCategory verificationStatus")
    .lean();
  const verifiedCount = allRecords.filter(
    (r) => r.verificationCategory !== "self_reported" && r.verificationStatus === "approved"
  ).length;

  athlete.latestScores = {
    performanceScore: savedEval.performanceScore,
    consistencyScore: savedEval.consistencyScore,
    improvementScore: savedEval.improvementScore,
    talentDiscoveryScore: savedEval.talentDiscoveryScore,
    confidenceLevel: savedEval.confidence?.level ?? null,
    emergingCategory: String(emerging?.category ?? "needs_more_evidence"),
    verifiedRecordsCount: verifiedCount,
    totalRecordsCount: allRecords.length,
    lastEvaluatedAt: new Date(),
  };
  await athlete.save();

  return savedEval;
}
