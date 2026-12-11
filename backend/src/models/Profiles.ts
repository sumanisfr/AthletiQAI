import mongoose, { Schema, Document, Types } from "mongoose";

export interface IAthleteProfile extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  fullName: string;
  avatarMediaKey?: string | null;
  ageGroup: string;
  state: string;
  district: string;
  city: string;
  institution?: string;
  sports: string[];
  primarySport?: string;
  rolesBySport: Record<string, string>;
  experienceYears: number;
  competitionLevel: "grassroots" | "school_college" | "district" | "state" | "national";
  bio?: string;
  physicalMetrics?: {
    heightCm?: number | null;
    weightKg?: number | null;
    dominantHandOrFoot?: string | null;
  };
  availabilityForTrials: boolean;
  visibility: "public_summary" | "professionals_only" | "private";
  hiddenFields: string[];
  exposure: {
    documentedCompetitions?: number | null;
    opportunitiesReceived?: number | null;
    selfReportedExposure: "low" | "moderate" | "high" | "unknown";
  };
  onboardingStep: number;
  onboardingCompleted: boolean;
  profileCompletionPct: number;
  latestScores: {
    performanceScore?: number | null;
    consistencyScore?: number | null;
    improvementScore?: number | null;
    talentDiscoveryScore?: number | null;
    confidenceLevel?: "Low" | "Moderate" | "High" | null;
    emergingCategory?: string | null;
    verifiedRecordsCount?: number;
    totalRecordsCount?: number;
    lastEvaluatedAt?: Date | null;
  };
  isSyntheticDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AthleteProfileSchema = new Schema<IAthleteProfile>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    fullName: { type: String, required: true, trim: true },
    avatarMediaKey: { type: String, default: null },
    ageGroup: { type: String, default: "18-21", index: true },
    state: { type: String, default: "", trim: true, index: true },
    district: { type: String, default: "", trim: true, index: true },
    city: { type: String, default: "", trim: true, index: true },
    institution: { type: String, default: "", trim: true },
    sports: { type: [String], default: [], index: true },
    primarySport: { type: String, default: "" },
    rolesBySport: { type: Schema.Types.Mixed, default: {} },
    experienceYears: { type: Number, default: 0, min: 0, max: 50 },
    competitionLevel: {
      type: String,
      enum: ["grassroots", "school_college", "district", "state", "national"],
      default: "grassroots",
      index: true,
    },
    bio: { type: String, default: "", maxlength: 1500 },
    physicalMetrics: {
      heightCm: { type: Number, default: null },
      weightKg: { type: Number, default: null },
      dominantHandOrFoot: { type: String, default: null },
    },
    availabilityForTrials: { type: Boolean, default: true, index: true },
    visibility: {
      type: String,
      enum: ["public_summary", "professionals_only", "private"],
      default: "professionals_only",
      index: true,
    },
    hiddenFields: { type: [String], default: [] },
    exposure: {
      documentedCompetitions: { type: Number, default: null },
      opportunitiesReceived: { type: Number, default: null },
      selfReportedExposure: {
        type: String,
        enum: ["low", "moderate", "high", "unknown"],
        default: "unknown",
      },
    },
    onboardingStep: { type: Number, default: 1, min: 1, max: 8 },
    onboardingCompleted: { type: Boolean, default: false },
    profileCompletionPct: { type: Number, default: 15, min: 0, max: 100 },
    latestScores: {
      performanceScore: { type: Number, default: null, index: true },
      consistencyScore: { type: Number, default: null },
      improvementScore: { type: Number, default: null },
      talentDiscoveryScore: { type: Number, default: null, index: true },
      confidenceLevel: {
        type: String,
        enum: ["Low", "Moderate", "High", null],
        default: null,
      },
      emergingCategory: { type: String, default: null, index: true },
      verifiedRecordsCount: { type: Number, default: 0 },
      totalRecordsCount: { type: Number, default: 0 },
      lastEvaluatedAt: { type: Date, default: null },
    },
    isSyntheticDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "athlete_profiles" }
);

AthleteProfileSchema.index({
  visibility: 1,
  sports: 1,
  state: 1,
  "latestScores.talentDiscoveryScore": -1,
});
AthleteProfileSchema.index({ fullName: "text", city: "text", district: "text", state: "text" });

export const AthleteProfileModel = mongoose.model<IAthleteProfile>(
  "AthleteProfile",
  AthleteProfileSchema
);

export interface IProfessionalProfile extends Document {
  userId: Types.ObjectId;
  role: "coach" | "scout";
  fullName: string;
  specializationSports: string[];
  organizationName: string;
  credentials: string;
  experienceYears: number;
  state: string;
  city: string;
  bio: string;
  verificationStatus: "pending_review" | "approved" | "rejected";
  verifiedByAdminId?: Types.ObjectId | null;
  verifiedAt?: Date | null;
  canVerifyEvidence: boolean;
  isSyntheticDemo: boolean;
}

const ProfessionalProfileSchema = new Schema<IProfessionalProfile>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    role: { type: String, enum: ["coach", "scout"], required: true },
    fullName: { type: String, required: true, trim: true },
    specializationSports: { type: [String], default: [] },
    organizationName: { type: String, default: "", trim: true },
    credentials: { type: String, default: "", trim: true },
    experienceYears: { type: Number, default: 0, min: 0 },
    state: { type: String, default: "" },
    city: { type: String, default: "" },
    bio: { type: String, default: "", maxlength: 1500 },
    verificationStatus: {
      type: String,
      enum: ["pending_review", "approved", "rejected"],
      default: "pending_review",
      index: true,
    },
    verifiedByAdminId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    verifiedAt: { type: Date, default: null },
    canVerifyEvidence: { type: Boolean, default: false },
    isSyntheticDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "professional_profiles" }
);

export const ProfessionalProfileModel = mongoose.model<IProfessionalProfile>(
  "ProfessionalProfile",
  ProfessionalProfileSchema
);

export interface IOrganization extends Document {
  ownerUserId: Types.ObjectId;
  name: string;
  organizationType:
    | "academy"
    | "school"
    | "college"
    | "club"
    | "tournament_organizer"
    | "sports_organization";
  sports: string[];
  state: string;
  district: string;
  city: string;
  description: string;
  website?: string;
  verificationStatus: "pending_review" | "approved" | "rejected";
  canVerifyEvidence: boolean;
  isSyntheticDemo: boolean;
}

const OrganizationSchema = new Schema<IOrganization>(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true },
    organizationType: {
      type: String,
      enum: [
        "academy",
        "school",
        "college",
        "club",
        "tournament_organizer",
        "sports_organization",
      ],
      default: "academy",
    },
    sports: { type: [String], default: [] },
    state: { type: String, default: "" },
    district: { type: String, default: "" },
    city: { type: String, default: "" },
    description: { type: String, default: "" },
    website: { type: String, default: "" },
    verificationStatus: {
      type: String,
      enum: ["pending_review", "approved", "rejected"],
      default: "pending_review",
      index: true,
    },
    canVerifyEvidence: { type: Boolean, default: false },
    isSyntheticDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "organizations" }
);

export const OrganizationModel = mongoose.model<IOrganization>(
  "Organization",
  OrganizationSchema
);

export interface IOrganizationMembership extends Document {
  organizationId: Types.ObjectId;
  userId: Types.ObjectId;
  memberRole: "owner" | "verifier" | "staff";
  status: "active" | "revoked";
}

const OrganizationMembershipSchema = new Schema<IOrganizationMembership>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    memberRole: { type: String, enum: ["owner", "verifier", "staff"], default: "staff" },
    status: { type: String, enum: ["active", "revoked"], default: "active" },
  },
  { timestamps: true, collection: "organization_memberships" }
);

OrganizationMembershipSchema.index({ organizationId: 1, userId: 1 }, { unique: true });

export const OrganizationMembershipModel = mongoose.model<IOrganizationMembership>(
  "OrganizationMembership",
  OrganizationMembershipSchema
);
