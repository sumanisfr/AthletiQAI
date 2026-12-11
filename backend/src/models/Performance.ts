import mongoose, { Schema, Document, Types } from "mongoose";

export interface IPerformanceRecord extends Document {
  _id: Types.ObjectId;
  athleteId: Types.ObjectId;
  userId: Types.ObjectId;
  sport: "cricket" | "football" | "basketball" | "athletics";
  position: string;
  performedAt: Date;
  competitionName: string;
  competitionLevel: "practice" | "school_college" | "district" | "state" | "national";
  location: string;
  metrics: Record<string, unknown>;
  derivedMetrics: Record<string, unknown>;
  evidenceIds: Types.ObjectId[];
  sourceOfInfo: string;
  verificationCategory:
    | "self_reported"
    | "coach_verified"
    | "academy_verified"
    | "tournament_verified"
    | "admin_verified";
  verificationStatus:
    | "pending_review"
    | "approved"
    | "rejected"
    | "changes_requested"
    | "revoked"
    | "expired";
  anomalyFlags: Array<{ code: string; severity: string; message: string }>;
  recordStatus: "active" | "archived" | "flagged";
  evaluationOutdated: boolean;
  version: number;
  idempotencyKey?: string;
  isSyntheticDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const PerformanceRecordSchema = new Schema<IPerformanceRecord>(
  {
    athleteId: { type: Schema.Types.ObjectId, ref: "AthleteProfile", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    sport: {
      type: String,
      enum: ["cricket", "football", "basketball", "athletics"],
      required: true,
      index: true,
    },
    position: { type: String, required: true, index: true },
    performedAt: { type: Date, required: true, index: true },
    competitionName: { type: String, required: true, trim: true },
    competitionLevel: {
      type: String,
      enum: ["practice", "school_college", "district", "state", "national"],
      default: "school_college",
    },
    location: { type: String, default: "" },
    metrics: { type: Schema.Types.Mixed, required: true },
    derivedMetrics: { type: Schema.Types.Mixed, default: {} },
    evidenceIds: [{ type: Schema.Types.ObjectId, ref: "EvidenceDocument" }],
    sourceOfInfo: { type: String, default: "athlete_entry" },
    verificationCategory: {
      type: String,
      enum: [
        "self_reported",
        "coach_verified",
        "academy_verified",
        "tournament_verified",
        "admin_verified",
      ],
      default: "self_reported",
    },
    verificationStatus: {
      type: String,
      enum: [
        "pending_review",
        "approved",
        "rejected",
        "changes_requested",
        "revoked",
        "expired",
      ],
      default: "pending_review",
    },
    anomalyFlags: { type: Schema.Types.Mixed, default: [] },
    recordStatus: {
      type: String,
      enum: ["active", "archived", "flagged"],
      default: "active",
      index: true,
    },
    evaluationOutdated: { type: Boolean, default: true },
    version: { type: Number, default: 1 },
    idempotencyKey: { type: String, sparse: true },
    isSyntheticDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "performance_records" }
);

PerformanceRecordSchema.index({ athleteId: 1, sport: 1, position: 1, performedAt: 1 });
PerformanceRecordSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);

export const PerformanceRecordModel = mongoose.model<IPerformanceRecord>(
  "PerformanceRecord",
  PerformanceRecordSchema
);

export interface IAchievement extends Document {
  athleteId: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  sport: string;
  competitionName: string;
  level: string;
  achievedAt: Date;
  resultSummary: string;
  evidenceId?: Types.ObjectId | null;
  verificationCategory: string;
  verificationStatus: string;
  isSyntheticDemo: boolean;
}

const AchievementSchema = new Schema<IAchievement>(
  {
    athleteId: { type: Schema.Types.ObjectId, ref: "AthleteProfile", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true },
    sport: { type: String, required: true },
    competitionName: { type: String, required: true },
    level: { type: String, default: "district" },
    achievedAt: { type: Date, required: true },
    resultSummary: { type: String, default: "" },
    evidenceId: { type: Schema.Types.ObjectId, ref: "EvidenceDocument", default: null },
    verificationCategory: { type: String, default: "self_reported" },
    verificationStatus: { type: String, default: "pending_review" },
    isSyntheticDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "achievements" }
);

export const AchievementModel = mongoose.model<IAchievement>("Achievement", AchievementSchema);

export interface IAiEvaluation extends Document {
  _id: Types.ObjectId;
  athleteId: Types.ObjectId;
  userId: Types.ObjectId;
  sport: string;
  position: string;
  status: "complete" | "provisional" | "insufficient_data";
  performanceScore?: number | null;
  consistencyScore?: number | null;
  improvementScore?: number | null;
  talentDiscoveryScore?: number | null;
  confidence: {
    level: "Low" | "Moderate" | "High";
    score: number;
    factors?: Record<string, number>;
    reasons: string[];
  };
  metricContributions: Array<Record<string, unknown>>;
  sessionHistory: Array<Record<string, unknown>>;
  improvementDetails: Record<string, unknown>;
  consistencyDetails: Record<string, unknown>;
  explanation: Record<string, unknown>;
  emergingClassification: Record<string, unknown>;
  mlTrendPrediction: Record<string, unknown>;
  formulaVersion: string;
  benchmarkVersion: string;
  modelVersion?: string;
  inputRecordVersions: Array<{ recordId: string; version: number }>;
  outdated: boolean;
  evaluatedAt: Date;
}

const AiEvaluationSchema = new Schema<IAiEvaluation>(
  {
    athleteId: { type: Schema.Types.ObjectId, ref: "AthleteProfile", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    sport: { type: String, required: true, index: true },
    position: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: ["complete", "provisional", "insufficient_data"],
      required: true,
    },
    performanceScore: { type: Number, default: null },
    consistencyScore: { type: Number, default: null },
    improvementScore: { type: Number, default: null },
    talentDiscoveryScore: { type: Number, default: null },
    confidence: { type: Schema.Types.Mixed, required: true },
    metricContributions: { type: Schema.Types.Mixed, default: [] },
    sessionHistory: { type: Schema.Types.Mixed, default: [] },
    improvementDetails: { type: Schema.Types.Mixed, default: {} },
    consistencyDetails: { type: Schema.Types.Mixed, default: {} },
    explanation: { type: Schema.Types.Mixed, required: true },
    emergingClassification: { type: Schema.Types.Mixed, default: {} },
    mlTrendPrediction: { type: Schema.Types.Mixed, default: {} },
    formulaVersion: { type: String, required: true },
    benchmarkVersion: { type: String, required: true },
    modelVersion: { type: String, default: null },
    inputRecordVersions: { type: Schema.Types.Mixed, default: [] },
    outdated: { type: Boolean, default: false },
    evaluatedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true, collection: "ai_evaluations" }
);

AiEvaluationSchema.index({ athleteId: 1, sport: 1, position: 1, evaluatedAt: -1 });

export const AiEvaluationModel = mongoose.model<IAiEvaluation>(
  "AiEvaluation",
  AiEvaluationSchema
);
