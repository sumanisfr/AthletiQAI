import bcrypt from "bcryptjs";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import {
  AthleteProfileModel,
  OrganizationModel,
  ProfessionalProfileModel,
} from "../models/Profiles.js";
import {
  AchievementModel,
  AiEvaluationModel,
  PerformanceRecordModel,
} from "../models/Performance.js";
import { ConsentRecordModel, UserModel } from "../models/User.js";
import {
  ScoutingReportModel,
  VerificationRequestModel,
} from "../models/VerificationAndMedia.js";
import {
  ConnectionModel,
  ConversationModel,
  MessageModel,
  OpportunityModel,
} from "../models/DiscoveryAndNetworking.js";
import { validateSportMetricsLocal } from "../services/aiClient.js";
import { runMigrations } from "./migrate.js";

const STATES_AND_CITIES = [
  { state: "Odisha", district: "Angul", city: "Talcher" },
  { state: "Odisha", district: "Cuttack", city: "Cuttack" },
  { state: "Odisha", district: "Sundargarh", city: "Rourkela" },
  { state: "Karnataka", district: "Bengaluru Urban", city: "Bengaluru" },
  { state: "Maharashtra", district: "Pune", city: "Pune" },
  { state: "Haryana", district: "Bhiwani", city: "Bhiwani" },
  { state: "Kerala", district: "Kozhikode", city: "Kozhikode" },
  { state: "Assam", district: "Kamrup", city: "Guwahati" },
  { state: "Tamil Nadu", district: "Coimbatore", city: "Coimbatore" },
  { state: "Punjab", district: "Patiala", city: "Patiala" },
  { state: "Rajasthan", district: "Jaipur", city: "Jaipur" },
  { state: "Jharkhand", district: "Ranchi", city: "Ranchi" },
];

const FIRST_NAMES = [
  "Arjun", "Priya", "Rohan", "Ananya", "Karthik", "Sneha",
  "Vikash", "Deepika", "Saurav", "Meghna", "Aditya", "Nandini",
  "Nikhil", "Kavya", "Pranav", "Ritika", "Harsh", "Pooja",
  "Manish", "Shreya", "Dev", "Tanvi", "Tushar", "Ishita",
];

const LAST_NAMES = [
  "Behera", "Nayak", "Sharma", "Patel", "Reddy", "Nair",
  "Deshmukh", "Kaur", "Das", "Verma", "Rao", "Biswas",
];

function deterministicRand(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

function clamp(v: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, v));
}

function buildMetricsForProfile(
  sport: string,
  position: string,
  archetype: "emerging" | "high" | "declining" | "limited" | "suspicious",
  step: number,
  seed: number
): Record<string, unknown> {
  const progress =
    archetype === "emerging"
      ? step * 0.12
      : archetype === "declining"
        ? -step * 0.1
        : archetype === "high"
          ? 0.6 + step * 0.03
          : 0.35 + step * 0.04;
  const jitter = (deterministicRand(seed + step * 17) - 0.5) * 0.08;
  const level = clamp(0.45 + progress + jitter, 0.1, 0.96);

  if (sport === "cricket") {
    if (position === "bowler") {
      const deliveries = 24 + Math.round(level * 24);
      const wickets = Math.max(0, Math.round(1 + level * 3.5));
      const runsConceded = Math.max(12, Math.round((deliveries / 6) * (8.5 - level * 3.5)));
      return {
        matches: 1,
        innings: 1,
        legal_deliveries: deliveries,
        runs_conceded: runsConceded,
        wickets,
        bowling_accuracy: Math.round(52 + level * 35),
        bowling_speed: Math.round(112 + level * 24),
        catches: Math.round(level * 2),
        fielding_assessment: Number((5.2 + level * 3.8).toFixed(1)),
        technique_assessment: Number((5.4 + level * 3.6).toFixed(1)),
      };
    }
    const balls = 25 + Math.round(level * 45);
    const runs = Math.round(14 + level * 68);
    return {
      matches: 1,
      innings: 1,
      runs,
      balls_faced: balls,
      times_dismissed: level > 0.8 ? 0 : 1,
      highest_score: runs,
      boundaries: Math.round(2 + level * 9),
      catches: Math.round(level * 2),
      stumpings: position === "wicketkeeper" ? Math.round(level * 2) : 0,
      fielding_assessment: Number((5.5 + level * 3.5).toFixed(1)),
      technique_assessment: Number((5.5 + level * 3.5).toFixed(1)),
    };
  }

  if (sport === "football") {
    const passesAtt = 32 + Math.round(level * 28);
    const passesComp = Math.min(passesAtt, Math.round(passesAtt * (0.6 + level * 0.28)));
    return {
      matches_played: 1,
      minutes_played: 90,
      goals: position === "goalkeeper" || position === "defender" ? 0 : Math.round(level * 1.4),
      assists: position === "goalkeeper" ? 0 : Math.round(level * 1.1),
      passes_attempted: passesAtt,
      passes_completed: passesComp,
      shots: position === "goalkeeper" ? 0 : 2 + Math.round(level * 3),
      shots_on_target: position === "goalkeeper" ? 0 : 1 + Math.round(level * 2),
      tackles: position === "goalkeeper" ? 0 : 1 + Math.round(level * 4),
      interceptions: position === "goalkeeper" ? 0 : 1 + Math.round(level * 3),
      dribbles: position === "goalkeeper" ? 0 : 1 + Math.round(level * 3),
      saves: position === "goalkeeper" ? 2 + Math.round(level * 4) : 0,
      positioning_assessment: Number((5.0 + level * 4.0).toFixed(1)),
      sprint_speed: Number((26.0 + level * 7.5).toFixed(1)),
      endurance: Number((5.5 + level * 3.8).toFixed(1)),
      physical_fitness: Number((5.5 + level * 3.8).toFixed(1)),
    };
  }

  if (sport === "basketball") {
    const fga = 10 + Math.round(level * 8);
    const fgm = Math.min(fga, Math.round(fga * (0.36 + level * 0.25)));
    const tpa = Math.min(fga, 4 + Math.round(level * 4));
    const tpm = Math.min(tpa, fgm, Math.round(tpa * (0.28 + level * 0.22)));
    const fta = 4 + Math.round(level * 4);
    const ftm = Math.min(fta, Math.round(fta * (0.65 + level * 0.25)));
    const points = tpm * 3 + (fgm - tpm) * 2 + ftm;
    return {
      games: 1,
      minutes: 34,
      points,
      assists: 2 + Math.round(level * 6),
      rebounds: 3 + Math.round(level * 8),
      steals: Math.round(level * 2.5),
      blocks: Math.round(level * 2.0),
      turnovers: Math.max(1, Math.round(4 - level * 2.5)),
      field_goals_attempted: fga,
      field_goals_made: fgm,
      three_pointers_attempted: tpa,
      three_pointers_made: tpm,
      free_throws_attempted: fta,
      free_throws_made: ftm,
      defensive_rating: Number((5.0 + level * 4.0).toFixed(1)),
      court_vision: Number((5.2 + level * 3.8).toFixed(1)),
      agility: Number((5.5 + level * 3.8).toFixed(1)),
      athleticism: Number((5.5 + level * 3.8).toFixed(1)),
    };
  }

  // Athletics
  if (position === "long_jump") {
    return {
      distance: Number((5.3 + level * 2.3).toFixed(2)),
      wind_assistance: 0.8,
      sprint_speed: Number((5.5 + level * 3.8).toFixed(1)),
      endurance_assessment: Number((5.5 + level * 3.0).toFixed(1)),
      technique_assessment: Number((5.2 + level * 4.0).toFixed(1)),
    };
  }
  if (position === "javelin_throw") {
    return {
      distance: Number((44.0 + level * 30.0).toFixed(2)),
      sprint_speed: Number((5.5 + level * 3.2).toFixed(1)),
      endurance_assessment: Number((5.8 + level * 3.0).toFixed(1)),
      technique_assessment: Number((5.4 + level * 3.8).toFixed(1)),
    };
  }
  if (position === "400m") {
    return {
      completion_time: Number((60.0 - level * 11.5).toFixed(2)),
      timing_method: "electronic_fat",
      sprint_speed: Number((5.5 + level * 3.8).toFixed(1)),
      endurance_assessment: Number((5.5 + level * 3.8).toFixed(1)),
      technique_assessment: Number((5.5 + level * 3.5).toFixed(1)),
    };
  }
  // Default 100m
  return {
    completion_time: Number((13.3 - level * 2.6).toFixed(2)),
    wind_assistance: 0.6,
    timing_method: "electronic_fat",
    sprint_speed: Number((5.5 + level * 3.8).toFixed(1)),
    endurance_assessment: Number((5.5 + level * 3.0).toFixed(1)),
    technique_assessment: Number((5.5 + level * 3.6).toFixed(1)),
  };
}

export async function seedDatabase(options: { silent?: boolean } = {}): Promise<void> {
  if (env.nodeEnv === "production" || !env.allowDemoSeed) {
    if (!options.silent) {
      logger.warn("Demo seeding is disabled in production or ALLOW_DEMO_SEED=false");
    }
    return;
  }

  await connectDatabase();
  await runMigrations();

  const existingCount = await UserModel.countDocuments({ isSyntheticDemo: true });
  if (existingCount > 0) {
    if (!options.silent) logger.info({ existingCount }, "Synthetic demo seed already present");
    return;
  }

  const demoPasswordHash = await bcrypt.hash(env.demoSeedPassword, 10);

  // 1. Primary Demo Accounts for all 5 roles
  const adminUser = await UserModel.create({
    email: "admin@demo.athletiq.local",
    passwordHash: demoPasswordHash,
    fullName: "Platform Administrator (Demo)",
    role: "admin",
    status: "active",
    emailVerified: true,
    isAdultConfirmed: true,
    isSyntheticDemo: true,
  });

  const coachUser = await UserModel.create({
    email: "meera.coach@demo.athletiq.local",
    passwordHash: demoPasswordHash,
    fullName: "Coach Meera Mohanty",
    role: "coach",
    status: "active",
    emailVerified: true,
    isAdultConfirmed: true,
    isSyntheticDemo: true,
  });
  await ProfessionalProfileModel.create({
    userId: coachUser._id,
    role: "coach",
    fullName: coachUser.fullName,
    specializationSports: ["athletics", "cricket"],
    organizationName: "Odisha Grassroots Athletics Trust",
    credentials: "NIS Certified Athletics Coach (Synthetic Demo)",
    experienceYears: 9,
    state: "Odisha",
    city: "Cuttack",
    bio: "Grassroots sprint and cricket development coach reviewing district-level athletes.",
    verificationStatus: "approved",
    verifiedByAdminId: adminUser._id,
    verifiedAt: new Date(),
    canVerifyEvidence: true,
    isSyntheticDemo: true,
  });

  const scoutUser = await UserModel.create({
    email: "vikram.scout@demo.athletiq.local",
    passwordHash: demoPasswordHash,
    fullName: "Vikramaditya Rao",
    role: "scout",
    status: "active",
    emailVerified: true,
    isAdultConfirmed: true,
    isSyntheticDemo: true,
  });
  await ProfessionalProfileModel.create({
    userId: scoutUser._id,
    role: "scout",
    fullName: scoutUser.fullName,
    specializationSports: ["cricket", "football", "basketball", "athletics"],
    organizationName: "Deccan Talent Scouting Collective",
    credentials: "Regional Multi-Sport Talent Scout (Synthetic Demo)",
    experienceYears: 7,
    state: "Karnataka",
    city: "Bengaluru",
    bio: "Scouting underrated rural and university athletes across India.",
    verificationStatus: "approved",
    verifiedByAdminId: adminUser._id,
    verifiedAt: new Date(),
    canVerifyEvidence: true,
    isSyntheticDemo: true,
  });

  // Pending professional awaiting admin review
  const pendingCoach = await UserModel.create({
    email: "pending.coach@demo.athletiq.local",
    passwordHash: demoPasswordHash,
    fullName: "Suresh Tripathy",
    role: "coach",
    status: "active",
    emailVerified: true,
    isAdultConfirmed: true,
    isSyntheticDemo: true,
  });
  await ProfessionalProfileModel.create({
    userId: pendingCoach._id,
    role: "coach",
    fullName: pendingCoach.fullName,
    specializationSports: ["football"],
    organizationName: "Sambalpur Youth Football Wing",
    credentials: "AIFF D-License (Pending Verification)",
    experienceYears: 4,
    state: "Odisha",
    city: "Sambalpur",
    verificationStatus: "pending_review",
    canVerifyEvidence: false,
    isSyntheticDemo: true,
  });

  const orgUser = await UserModel.create({
    email: "kalinga.academy@demo.athletiq.local",
    passwordHash: demoPasswordHash,
    fullName: "Kalinga Sports Academy (Demo)",
    role: "organization",
    status: "active",
    emailVerified: true,
    isAdultConfirmed: true,
    isSyntheticDemo: true,
  });
  await OrganizationModel.create({
    ownerUserId: orgUser._id,
    name: "Kalinga Sports Academy (Synthetic Demo)",
    organizationType: "academy",
    sports: ["athletics", "football", "cricket", "basketball"],
    state: "Odisha",
    district: "Khordha",
    city: "Bhubaneswar",
    description: "Demonstration regional sports academy supporting grassroots talent trials.",
    verificationStatus: "approved",
    canVerifyEvidence: true,
    isSyntheticDemo: true,
  });

  // 2. Generate 48 fictional adult athletes (12 per sport)
  const sportConfigs: Array<{ sport: "cricket" | "football" | "basketball" | "athletics"; positions: string[] }> = [
    { sport: "cricket", positions: ["batsman", "bowler", "all_rounder", "wicketkeeper"] },
    { sport: "football", positions: ["forward", "midfielder", "defender", "goalkeeper"] },
    { sport: "basketball", positions: ["point_guard", "shooting_guard", "small_forward", "power_forward", "center"] },
    { sport: "athletics", positions: ["100m", "400m", "long_jump", "javelin_throw"] },
  ];

  let athleteIndex = 0;
  let featuredAthleteUserId = "";
  let featuredAthleteProfileId = "";
  let featuredEvalId = "";

  for (const cfg of sportConfigs) {
    for (let j = 0; j < 12; j++) {
      athleteIndex += 1;
      const isPrimaryDemoAthlete = cfg.sport === "athletics" && j === 0;
      const position = isPrimaryDemoAthlete
        ? "100m"
        : cfg.positions[j % cfg.positions.length];
      const archetype: "emerging" | "high" | "declining" | "limited" | "suspicious" =
        j < 4
          ? "emerging"
          : j < 8
            ? "high"
            : j < 10
              ? "declining"
              : j === 10
                ? "limited"
                : "suspicious";

      const loc = STATES_AND_CITIES[(athleteIndex + j) % STATES_AND_CITIES.length];
      const fullName = isPrimaryDemoAthlete
        ? "Arjun Swain (Demo)"
        : `${FIRST_NAMES[athleteIndex % FIRST_NAMES.length]} ${LAST_NAMES[(athleteIndex * 3) % LAST_NAMES.length]}`;
      const email = isPrimaryDemoAthlete
        ? "arjun.athlete@demo.athletiq.local"
        : `athlete.${cfg.sport}.${j + 1}@demo.athletiq.local`;

      const user = await UserModel.create({
        email,
        passwordHash: demoPasswordHash,
        fullName,
        role: "athlete",
        status: "active",
        emailVerified: true,
        dateOfBirth: new Date(2003, (athleteIndex % 11), 15),
        isAdultConfirmed: true,
        isSyntheticDemo: true,
      });

      await ConsentRecordModel.create({
        userId: user._id,
        consentType: "terms_privacy",
        granted: true,
        version: "1.0",
      });

      const obsCount = archetype === "limited" ? 2 : 6;
      const perfBase =
        archetype === "high"
          ? 78 + (j % 4) * 3
          : archetype === "emerging"
            ? 68 + (j % 4) * 2.5
            : archetype === "declining"
              ? 56 - (j % 2) * 3
              : 62;
      const impScore =
        archetype === "limited"
          ? null
          : archetype === "emerging"
            ? 68 + (j % 3) * 4
            : archetype === "high"
              ? 56 + (j % 3) * 2
              : 38;
      const consScore = archetype === "limited" ? null : 76 + ((athleteIndex % 5) * 3);
      const tds =
        impScore !== null && consScore !== null
          ? Number((0.5 * perfBase + 0.3 * impScore + 0.2 * consScore).toFixed(1))
          : null;
      const emergingCategory =
        archetype === "limited"
          ? "needs_more_evidence"
          : archetype === "emerging"
            ? "emerging_talent"
            : archetype === "high"
              ? "high_performance"
              : "consistent_performer";

      const profile = await AthleteProfileModel.create({
        userId: user._id,
        fullName,
        ageGroup: athleteIndex % 2 === 0 ? "18-21" : "22-25",
        state: loc.state,
        district: loc.district,
        city: loc.city,
        institution: `${loc.city} Government College Sports Club (Synthetic)`,
        sports: [cfg.sport],
        primarySport: cfg.sport,
        rolesBySport: { [cfg.sport]: position },
        experienceYears: 2 + (athleteIndex % 6),
        competitionLevel: archetype === "high" ? "state" : archetype === "emerging" ? "district" : "school_college",
        bio: `Synthetic demonstration ${cfg.sport} athlete (${position}) from ${loc.city}, ${loc.state}.`,
        availabilityForTrials: true,
        visibility: j % 5 === 0 ? "public_summary" : "professionals_only",
        exposure: {
          documentedCompetitions: archetype === "emerging" ? 2 : 7,
          opportunitiesReceived: archetype === "emerging" ? 0 : 2,
          selfReportedExposure: archetype === "emerging" ? "low" : "moderate",
        },
        onboardingStep: 8,
        onboardingCompleted: true,
        profileCompletionPct: 95,
        latestScores: {
          performanceScore: perfBase,
          consistencyScore: consScore,
          improvementScore: impScore,
          talentDiscoveryScore: tds,
          confidenceLevel: archetype === "limited" ? "Low" : j % 2 === 0 ? "High" : "Moderate",
          emergingCategory,
          verifiedRecordsCount: archetype === "limited" ? 0 : 3,
          totalRecordsCount: obsCount,
          lastEvaluatedAt: new Date(),
        },
        isSyntheticDemo: true,
      });

      const createdRecords = [];
      for (let s = 0; s < obsCount; s++) {
        const dt = new Date(Date.UTC(2026, s, 12));
        const metrics = buildMetricsForProfile(cfg.sport, position, archetype, s, athleteIndex * 31);
        const local = validateSportMetricsLocal(cfg.sport, position, metrics);
        const isVerified = s < 3 && archetype !== "limited" && archetype !== "suspicious";

        const rec = await PerformanceRecordModel.create({
          athleteId: profile._id,
          userId: user._id,
          sport: cfg.sport,
          position,
          performedAt: dt,
          competitionName: `${loc.district} Open Meet #${s + 1} (Synthetic)`,
          competitionLevel: archetype === "high" ? "state" : "district",
          location: `${loc.city}, ${loc.state}`,
          metrics,
          derivedMetrics: { ...metrics, ...local.derivedMetrics },
          verificationCategory: isVerified
            ? s % 2 === 0
              ? "coach_verified"
              : "tournament_verified"
            : "self_reported",
          verificationStatus: isVerified ? "approved" : "pending_review",
          anomalyFlags:
            archetype === "suspicious" && s === obsCount - 1
              ? [
                  {
                    code: "STATISTICAL_OUTLIER",
                    severity: "medium",
                    message: "Synthetic flagged outlier submission awaiting administrator review.",
                  },
                ]
              : [],
          recordStatus: archetype === "suspicious" && s === obsCount - 1 ? "flagged" : "active",
          evaluationOutdated: false,
          version: 1,
          isSyntheticDemo: true,
        });
        createdRecords.push(rec);

        if (archetype !== "limited" && s === obsCount - 1 && !isVerified) {
          await VerificationRequestModel.create({
            athleteId: profile._id,
            athleteUserId: user._id,
            targetType: "performance_record",
            targetId: rec._id,
            targetVersion: 1,
            requestedCategory: "coach_verified",
            status: "pending_review",
          });
        }
      }

      await AchievementModel.create({
        athleteId: profile._id,
        userId: user._id,
        title: `${loc.district} Inter-College ${cfg.sport.toUpperCase()} Finalist (Synthetic)`,
        sport: cfg.sport,
        competitionName: `${loc.state} Youth Games`,
        level: "district",
        achievedAt: new Date(Date.UTC(2026, 4, 20)),
        resultSummary: "Synthetic academic demonstration achievement record.",
        verificationCategory: "coach_verified",
        verificationStatus: "approved",
        isSyntheticDemo: true,
      });

      const sessionHistory = createdRecords.map((r, idx) => ({
        recordId: r._id.toString(),
        performedAt: r.performedAt.toISOString(),
        score: Number(
          clamp(
            perfBase + (archetype === "emerging" ? (idx - 2.5) * 3 : (idx - 2.5) * 0.8)
          ).toFixed(1)
        ),
        verificationCategory: r.verificationCategory,
        verificationStatus: r.verificationStatus,
      }));

      const evalDoc = await AiEvaluationModel.create({
        athleteId: profile._id,
        userId: user._id,
        sport: cfg.sport,
        position,
        status: tds !== null ? "complete" : "provisional",
        performanceScore: perfBase,
        consistencyScore: consScore,
        improvementScore: impScore,
        talentDiscoveryScore: tds,
        confidence: {
          level: archetype === "limited" ? "Low" : j % 2 === 0 ? "High" : "Moderate",
          score: archetype === "limited" ? 36 : 78,
          reasons: [
            `Evaluated ${obsCount} synthetic demonstration observation(s).`,
            "Demonstration benchmarks used (not official governing-body standards).",
          ],
        },
        metricContributions: [
          {
            key: "primary_skill",
            label: "Role / Event Primary Output",
            unit: "",
            averageEvaluatedValue: perfBase,
            averageNormalizedScore: perfBase,
            averageWeight: 0.7,
            contribution: Number((perfBase * 0.7).toFixed(2)),
          },
          {
            key: "technique_physical",
            label: "Technique & Physical Assessment",
            unit: "/10",
            averageEvaluatedValue: 7.5,
            averageNormalizedScore: perfBase,
            averageWeight: 0.3,
            contribution: Number((perfBase * 0.3).toFixed(2)),
          },
        ],
        sessionHistory,
        improvementDetails: { available: impScore !== null },
        consistencyDetails: { available: consScore !== null, observationCount: obsCount },
        explanation: {
          summary: `Synthetic demonstration evaluation for ${fullName} in ${cfg.sport} (${position}). Performance ${perfBase.toFixed(1)}/100.`,
          topStrengths: [
            {
              key: "primary_skill",
              label: "Primary Discipline Output",
              normalizedScore: perfBase,
              reason: "Consistent progression against prototype demonstration benchmarks.",
            },
          ],
          improvementAreas: [
            {
              key: "verification",
              label: "Official Competition Verification",
              normalizedScore: 55,
              reason: "Additional tournament-verified entries will raise confidence.",
            },
          ],
          developmentRoadmap: [
            "Continue logging structured competition performances.",
            "Upload supporting match sheets or running-form videos for review.",
          ],
          humanJudgmentDisclaimer:
            "AI evaluation serves strictly as decision-support for coaches and scouts.",
        },
        emergingClassification: {
          category: emergingCategory,
          label: emergingCategory.replace("_", " "),
          reasons: ["Computed from synthetic demonstration performance and exposure indicators."],
          exposureStatus: archetype === "emerging" ? "limited" : "established",
        },
        formulaVersion: "1.0.0",
        benchmarkVersion: "2026.1-demo",
        evaluatedAt: new Date(),
      });

      if (isPrimaryDemoAthlete) {
        featuredAthleteUserId = user._id.toString();
        featuredAthleteProfileId = profile._id.toString();
        featuredEvalId = evalDoc._id.toString();
      }
    }
  }

  // 3. Seed Sample Opportunities (labeled Synthetic Demo)
  await OpportunityModel.create([
    {
      organizerUserId: orgUser._id,
      organizerName: "Kalinga Sports Academy (Synthetic Demo)",
      organizerRole: "organization",
      title: "[DEMO] Odisha State Grassroots Athletics & Sprint Selection Trial",
      opportunityType: "trial",
      sport: "athletics",
      state: "Odisha",
      city: "Bhubaneswar",
      eligibility: "Adults 18–25 with district or college timing records",
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      eventDate: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000),
      description:
        "Synthetic demonstration opportunity for testing end-to-end trial applications and applicant shortlisting.",
      isVerifiedOrganizer: true,
      isSyntheticDemo: true,
      status: "open",
    },
    {
      organizerUserId: coachUser._id,
      organizerName: "Odisha Grassroots Athletics Trust (Synthetic Demo)",
      organizerRole: "coach",
      title: "[DEMO] Regional Cricket Pace & All-Rounder Assessment Camp",
      opportunityType: "training_camp",
      sport: "cricket",
      state: "Odisha",
      city: "Cuttack",
      eligibility: "Open Adult Club/College Cricketers",
      deadline: new Date(Date.now() + 25 * 24 * 60 * 60 * 1000),
      eventDate: new Date(Date.now() + 40 * 24 * 60 * 60 * 1000),
      description:
        "Synthetic demonstration training camp listing for Cricket applicants.",
      isVerifiedOrganizer: true,
      isSyntheticDemo: true,
      status: "open",
    },
    {
      organizerUserId: orgUser._id,
      organizerName: "Kalinga Sports Academy (Synthetic Demo)",
      organizerRole: "organization",
      title: "[DEMO] Inter-District Football & Basketball Scholarship Screening",
      opportunityType: "scholarship",
      sport: "football",
      state: "Karnataka",
      city: "Bengaluru",
      eligibility: "Adults 18–23",
      deadline: new Date(Date.now() + 35 * 24 * 60 * 60 * 1000),
      eventDate: new Date(Date.now() + 50 * 24 * 60 * 60 * 1000),
      description:
        "Synthetic demonstration scholarship screening event.",
      isVerifiedOrganizer: true,
      isSyntheticDemo: true,
      status: "open",
    },
  ]);

  // 4. Seed Sample Connection, Conversation, and Scouting Report for primary demo athlete
  if (featuredAthleteUserId && featuredEvalId) {
    const conn = await ConnectionModel.create({
      requesterId: scoutUser._id,
      recipientId: featuredAthleteUserId,
      participants: [scoutUser._id, featuredAthleteUserId],
      status: "accepted",
      message: "Impressed by your consistent 100m progression. Let us connect.",
    });
    const conv = await ConversationModel.create({
      participants: [scoutUser._id, featuredAthleteUserId],
      connectionId: conn._id,
      lastMessageAt: new Date(),
      lastMessagePreview: "Hello Arjun! Looking forward to seeing your upcoming trials.",
    });
    await MessageModel.create({
      conversationId: conv._id,
      senderId: scoutUser._id,
      content: "Hello Arjun! Looking forward to seeing your upcoming trials.",
      readBy: [scoutUser._id],
    });

    const evalDoc = await AiEvaluationModel.findById(featuredEvalId).lean();
    if (evalDoc) {
      await ScoutingReportModel.create({
        athleteId: featuredAthleteProfileId,
        evaluationId: evalDoc._id,
        generatedByUserId: scoutUser._id,
        generatedByRole: "scout",
        sport: evalDoc.sport,
        position: evalDoc.position,
        title: "[DEMO] Arjun Swain — 100m Sprint Scouting Report",
        snapshot: {
          generatedAt: new Date().toISOString(),
          athlete: {
            id: featuredAthleteProfileId,
            fullName: "Arjun Swain (Demo)",
            ageGroup: "18-21",
            city: "Talcher",
            district: "Angul",
            state: "Odisha",
            competitionLevel: "district",
          },
          evaluation: evalDoc,
          explanation: evalDoc.explanation,
          verifiedRecordsCount: 3,
          totalRecordsCount: 6,
        },
      });
    }
  }

  if (!options.silent) {
    logger.info("Seeded 48 synthetic adult athletes (12 per sport) + professionals + opportunities");
  }
}

if (process.argv[1]?.includes("seed")) {
  seedDatabase()
    .then(() => disconnectDatabase())
    .catch((err) => {
      logger.error({ err }, "Seed failed");
      process.exit(1);
    });
}
