export type UserRole = "athlete" | "coach" | "scout" | "organization" | "admin";
export type SportId = "cricket" | "football" | "basketball" | "athletics";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  status?: string;
  emailVerified: boolean;
}

export interface AthleteProfile {
  _id: string;
  userId: string;
  fullName: string;
  ageGroup: string;
  state: string;
  district: string;
  city: string;
  institution?: string;
  sports: SportId[];
  primarySport?: string;
  rolesBySport: Record<string, string>;
  experienceYears: number;
  competitionLevel: string;
  bio?: string;
  physicalMetrics?: {
    heightCm?: number | null;
    weightKg?: number | null;
    dominantHandOrFoot?: string | null;
  };
  availabilityForTrials: boolean;
  visibility: "public_summary" | "professionals_only" | "private";
  hiddenFields: string[];
  exposure?: {
    documentedCompetitions?: number | null;
    opportunitiesReceived?: number | null;
    selfReportedExposure: "low" | "moderate" | "high" | "unknown";
  };
  onboardingStep: number;
  onboardingCompleted: boolean;
  profileCompletionPct: number;
  latestScores?: {
    performanceScore?: number | null;
    consistencyScore?: number | null;
    improvementScore?: number | null;
    talentDiscoveryScore?: number | null;
    confidenceLevel?: "Low" | "Moderate" | "High" | null;
    emergingCategory?: string | null;
    verifiedRecordsCount?: number;
    totalRecordsCount?: number;
    lastEvaluatedAt?: string | null;
  };
  isSyntheticDemo?: boolean;
}

export interface PerformanceRecord {
  _id: string;
  athleteId: string;
  sport: SportId;
  position: string;
  performedAt: string;
  competitionName: string;
  competitionLevel: string;
  location: string;
  metrics: Record<string, unknown>;
  derivedMetrics: Record<string, unknown>;
  verificationCategory: string;
  verificationStatus: string;
  anomalyFlags: Array<{ code: string; severity: string; message: string }>;
  recordStatus: string;
  evaluationOutdated: boolean;
  version: number;
}

export interface AiEvaluation {
  _id: string;
  athleteId: string;
  sport: SportId;
  position: string;
  status: "complete" | "provisional" | "insufficient_data";
  performanceScore: number | null;
  consistencyScore: number | null;
  improvementScore: number | null;
  talentDiscoveryScore: number | null;
  confidence: {
    level: "Low" | "Moderate" | "High";
    score: number;
    factors?: Record<string, number>;
    reasons: string[];
  };
  metricContributions: Array<{
    key: string;
    label: string;
    unit: string;
    averageEvaluatedValue: number;
    averageNormalizedScore: number;
    averageWeight: number;
    contribution: number;
    benchmarkLower?: number;
    benchmarkUpper?: number;
    benchmarkSource?: string;
  }>;
  sessionHistory: Array<{
    recordId: string;
    performedAt: string;
    score: number;
    verificationCategory: string;
    verificationStatus: string;
  }>;
  improvementDetails: Record<string, unknown>;
  consistencyDetails: Record<string, unknown>;
  explanation: {
    summary: string;
    topStrengths: Array<{ key: string; label: string; normalizedScore: number; reason: string }>;
    improvementAreas: Array<{ key: string; label: string; normalizedScore: number; reason: string }>;
    developmentRoadmap: string[];
    humanJudgmentDisclaimer: string;
  };
  emergingClassification?: {
    category: string;
    label: string;
    reasons: string[];
    exposureStatus: string;
  };
  mlTrendPrediction?: {
    available: boolean;
    isSyntheticModel?: boolean;
    modelName?: string;
    predictedNextCyclePerformance?: number;
    shapValues?: Array<{ feature: string; rawValue: number; shapValue: number }>;
    disclaimer?: string;
  };
  formulaVersion: string;
  benchmarkVersion: string;
  evaluatedAt: string;
}
