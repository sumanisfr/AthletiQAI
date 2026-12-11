import mongoose, { Schema, Document, Types } from "mongoose";

export interface IEvidenceDocument extends Document {
  _id: Types.ObjectId;
  athleteId: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  documentType:
    | "certificate"
    | "competition_result"
    | "achievement"
    | "fitness_assessment"
    | "performance_sheet";
  sport: string;
  storageKey: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256Hash: string;
  duplicateFileDetected: boolean;
  quarantineStatus: "clean" | "quarantined";
  sharingEnabled: boolean;
  verificationCategory: string;
  verificationStatus: string;
  version: number;
  isSyntheticDemo: boolean;
}

const EvidenceDocumentSchema = new Schema<IEvidenceDocument>(
  {
    athleteId: { type: Schema.Types.ObjectId, ref: "AthleteProfile", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true },
    documentType: {
      type: String,
      enum: [
        "certificate",
        "competition_result",
        "achievement",
        "fitness_assessment",
        "performance_sheet",
      ],
      required: true,
    },
    sport: { type: String, required: true },
    storageKey: { type: String, required: true },
    originalFilename: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    sha256Hash: { type: String, required: true, index: true },
    duplicateFileDetected: { type: Boolean, default: false },
    quarantineStatus: {
      type: String,
      enum: ["clean", "quarantined"],
      default: "clean",
    },
    sharingEnabled: { type: Boolean, default: true },
    verificationCategory: { type: String, default: "self_reported" },
    verificationStatus: { type: String, default: "pending_review" },
    version: { type: Number, default: 1 },
    isSyntheticDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "evidence_documents" }
);

export const EvidenceDocumentModel = mongoose.model<IEvidenceDocument>(
  "EvidenceDocument",
  EvidenceDocumentSchema
);

export interface IVerificationRequest extends Document {
  _id: Types.ObjectId;
  athleteId: Types.ObjectId;
  athleteUserId: Types.ObjectId;
  targetType: "performance_record" | "evidence_document" | "achievement";
  targetId: Types.ObjectId;
  targetVersion: number;
  requestedCategory:
    | "coach_verified"
    | "academy_verified"
    | "tournament_verified"
    | "admin_verified";
  status:
    | "pending_review"
    | "approved"
    | "rejected"
    | "changes_requested"
    | "revoked"
    | "expired";
  assignedVerifierId?: Types.ObjectId | null;
  reviewerId?: Types.ObjectId | null;
  reviewerRole?: string | null;
  reviewNotes?: string;
  reviewedAt?: Date | null;
  expiresAt?: Date | null;
}

const VerificationRequestSchema = new Schema<IVerificationRequest>(
  {
    athleteId: { type: Schema.Types.ObjectId, ref: "AthleteProfile", required: true, index: true },
    athleteUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    targetType: {
      type: String,
      enum: ["performance_record", "evidence_document", "achievement"],
      required: true,
    },
    targetId: { type: Schema.Types.ObjectId, required: true, index: true },
    targetVersion: { type: Number, default: 1 },
    requestedCategory: {
      type: String,
      enum: ["coach_verified", "academy_verified", "tournament_verified", "admin_verified"],
      required: true,
    },
    status: {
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
      index: true,
    },
    assignedVerifierId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewerId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewerRole: { type: String, default: null },
    reviewNotes: { type: String, default: "" },
    reviewedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "verification_requests" }
);

export const VerificationRequestModel = mongoose.model<IVerificationRequest>(
  "VerificationRequest",
  VerificationRequestSchema
);

export interface IVerificationEvent extends Document {
  verificationRequestId: Types.ObjectId;
  targetType: string;
  targetId: Types.ObjectId;
  targetVersion: number;
  athleteId: Types.ObjectId;
  verifierId: Types.ObjectId;
  verifierRole: string;
  verificationCategory: string;
  previousStatus: string;
  newStatus: string;
  notes: string;
  createdAt: Date;
}

const VerificationEventSchema = new Schema<IVerificationEvent>(
  {
    verificationRequestId: {
      type: Schema.Types.ObjectId,
      ref: "VerificationRequest",
      required: true,
      index: true,
    },
    targetType: { type: String, required: true },
    targetId: { type: Schema.Types.ObjectId, required: true },
    targetVersion: { type: Number, required: true },
    athleteId: { type: Schema.Types.ObjectId, ref: "AthleteProfile", required: true },
    verifierId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    verifierRole: { type: String, required: true },
    verificationCategory: { type: String, required: true },
    previousStatus: { type: String, required: true },
    newStatus: { type: String, required: true },
    notes: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "verification_events" }
);

export const VerificationEventModel = mongoose.model<IVerificationEvent>(
  "VerificationEvent",
  VerificationEventSchema
);

export interface IVideoUpload extends Document {
  _id: Types.ObjectId;
  athleteId: Types.ObjectId;
  userId: Types.ObjectId;
  sport: string;
  title: string;
  storageKey: string;
  overlayStorageKey?: string | null;
  mimeType: string;
  sizeBytes: number;
  sha256Hash: string;
  analysisType: string;
  analysisStatus: "uploaded" | "queued" | "processing" | "completed" | "failed" | "cancelled";
  analysisResult?: Record<string, unknown> | null;
}

const VideoUploadSchema = new Schema<IVideoUpload>(
  {
    athleteId: { type: Schema.Types.ObjectId, ref: "AthleteProfile", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    sport: { type: String, required: true },
    title: { type: String, required: true },
    storageKey: { type: String, required: true },
    overlayStorageKey: { type: String, default: null },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    sha256Hash: { type: String, required: true },
    analysisType: { type: String, default: "athletics_running_form" },
    analysisStatus: {
      type: String,
      enum: ["uploaded", "queued", "processing", "completed", "failed", "cancelled"],
      default: "uploaded",
    },
    analysisResult: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true, collection: "video_uploads" }
);

export const VideoUploadModel = mongoose.model<IVideoUpload>("VideoUpload", VideoUploadSchema);

export interface IAnalysisJob extends Document {
  _id: Types.ObjectId;
  jobType: "ai_evaluation" | "video_analysis" | "report_generation" | "batch_evaluation";
  userId: Types.ObjectId;
  targetId: string;
  status: "queued" | "processing" | "completed" | "failed" | "cancelled";
  attempts: number;
  maxAttempts: number;
  payload: Record<string, unknown>;
  result?: Record<string, unknown> | null;
  errorMessage?: string | null;
  startedAt?: Date | null;
  completedAt?: Date | null;
}

const AnalysisJobSchema = new Schema<IAnalysisJob>(
  {
    jobType: {
      type: String,
      enum: ["ai_evaluation", "video_analysis", "report_generation", "batch_evaluation"],
      required: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    targetId: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: ["queued", "processing", "completed", "failed", "cancelled"],
      default: "queued",
      index: true,
    },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 3 },
    payload: { type: Schema.Types.Mixed, default: {} },
    result: { type: Schema.Types.Mixed, default: null },
    errorMessage: { type: String, default: null },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "analysis_jobs" }
);

export const AnalysisJobModel = mongoose.model<IAnalysisJob>("AnalysisJob", AnalysisJobSchema);

export interface IScoutingReport extends Document {
  _id: Types.ObjectId;
  athleteId: Types.ObjectId;
  evaluationId: Types.ObjectId;
  generatedByUserId: Types.ObjectId;
  generatedByRole: string;
  sport: string;
  position: string;
  title: string;
  snapshot: Record<string, unknown>;
  shareToken?: string | null;
  isPublicShareEnabled: boolean;
  generatedAt: Date;
}

const ScoutingReportSchema = new Schema<IScoutingReport>(
  {
    athleteId: { type: Schema.Types.ObjectId, ref: "AthleteProfile", required: true, index: true },
    evaluationId: { type: Schema.Types.ObjectId, ref: "AiEvaluation", required: true },
    generatedByUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    generatedByRole: { type: String, required: true },
    sport: { type: String, required: true },
    position: { type: String, required: true },
    title: { type: String, required: true },
    snapshot: { type: Schema.Types.Mixed, required: true },
    shareToken: { type: String, default: null, sparse: true },
    isPublicShareEnabled: { type: Boolean, default: false },
    generatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: "scouting_reports" }
);

export const ScoutingReportModel = mongoose.model<IScoutingReport>(
  "ScoutingReport",
  ScoutingReportSchema
);
