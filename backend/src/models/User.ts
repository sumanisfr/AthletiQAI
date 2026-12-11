import mongoose, { Schema, Document, Types } from "mongoose";

export type UserRole = "athlete" | "coach" | "scout" | "organization" | "admin";
export type AccountStatus = "active" | "suspended" | "pending_deletion" | "deleted";

export interface IUser extends Document {
  _id: Types.ObjectId;
  email: string;
  passwordHash: string;
  fullName: string;
  role: UserRole;
  status: AccountStatus;
  emailVerified: boolean;
  emailVerificationTokenHash?: string | null;
  passwordResetTokenHash?: string | null;
  passwordResetExpiresAt?: Date | null;
  dateOfBirth?: Date | null;
  isAdultConfirmed: boolean;
  isSyntheticDemo: boolean;
  failedLoginAttempts: number;
  lockedUntil?: Date | null;
  lastLoginAt?: Date | null;
  deletionRequestedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    role: {
      type: String,
      enum: ["athlete", "coach", "scout", "organization", "admin"],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["active", "suspended", "pending_deletion", "deleted"],
      default: "active",
      index: true,
    },
    emailVerified: { type: Boolean, default: false },
    emailVerificationTokenHash: { type: String, default: null, select: false },
    passwordResetTokenHash: { type: String, default: null, select: false },
    passwordResetExpiresAt: { type: Date, default: null, select: false },
    dateOfBirth: { type: Date, default: null },
    isAdultConfirmed: { type: Boolean, default: true },
    isSyntheticDemo: { type: Boolean, default: false, index: true },
    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    deletionRequestedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "users" }
);

export const UserModel = mongoose.model<IUser>("User", UserSchema);

export interface IRefreshSession extends Document {
  userId: Types.ObjectId;
  tokenHash: string;
  familyId: string;
  userAgent?: string;
  ipAddress?: string;
  expiresAt: Date;
  revokedAt?: Date | null;
  replacedByTokenHash?: string | null;
  createdAt: Date;
}

const RefreshSessionSchema = new Schema<IRefreshSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    familyId: { type: String, required: true, index: true },
    userAgent: { type: String },
    ipAddress: { type: String },
    expiresAt: { type: Date, required: true, index: true },
    revokedAt: { type: Date, default: null },
    replacedByTokenHash: { type: String, default: null },
  },
  { timestamps: true, collection: "refresh_sessions" }
);

export const RefreshSessionModel = mongoose.model<IRefreshSession>(
  "RefreshSession",
  RefreshSessionSchema
);

export interface IConsentRecord extends Document {
  userId: Types.ObjectId;
  consentType: "terms_privacy" | "data_processing" | "professional_discovery";
  granted: boolean;
  version: string;
  grantedAt: Date;
  withdrawnAt?: Date | null;
  ipAddress?: string;
}

const ConsentRecordSchema = new Schema<IConsentRecord>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    consentType: {
      type: String,
      enum: ["terms_privacy", "data_processing", "professional_discovery"],
      required: true,
    },
    granted: { type: Boolean, required: true },
    version: { type: String, default: "1.0" },
    grantedAt: { type: Date, default: Date.now },
    withdrawnAt: { type: Date, default: null },
    ipAddress: { type: String },
  },
  { timestamps: true, collection: "consent_records" }
);

export const ConsentRecordModel = mongoose.model<IConsentRecord>(
  "ConsentRecord",
  ConsentRecordSchema
);

export interface IAuditLog extends Document {
  actorId?: Types.ObjectId | null;
  actorRole?: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: Record<string, unknown>;
  correlationId?: string;
  ipAddress?: string;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    actorId: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
    actorRole: { type: String, default: "system" },
    action: { type: String, required: true, index: true },
    targetType: { type: String, required: true, index: true },
    targetId: { type: String },
    details: { type: Schema.Types.Mixed, default: {} },
    correlationId: { type: String },
    ipAddress: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "audit_logs" }
);

AuditLogSchema.index({ createdAt: -1 });

export const AuditLogModel = mongoose.model<IAuditLog>("AuditLog", AuditLogSchema);
