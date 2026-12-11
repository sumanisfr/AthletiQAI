import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { optionalAuth, requireAuth, requireRole } from "../middleware/auth.js";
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
import { ConsentRecordModel } from "../models/User.js";
import { generateAthleteProfilePdfBuffer } from "../services/pdfService.js";
import { AppError, ErrorCodes, okResponse } from "../utils/errors.js";

const router = Router();

const updateAthleteSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  ageGroup: z.string().max(30).optional(),
  state: z.string().max(80).optional(),
  district: z.string().max(80).optional(),
  city: z.string().max(80).optional(),
  institution: z.string().max(160).optional(),
  sports: z.array(z.enum(["cricket", "football", "basketball", "athletics"])).optional(),
  primarySport: z.string().optional(),
  rolesBySport: z.record(z.string()).optional(),
  experienceYears: z.number().min(0).max(50).optional(),
  competitionLevel: z
    .enum(["grassroots", "school_college", "district", "state", "national"])
    .optional(),
  bio: z.string().max(1500).optional(),
  physicalMetrics: z
    .object({
      heightCm: z.number().min(100).max(250).nullable().optional(),
      weightKg: z.number().min(30).max(200).nullable().optional(),
      dominantHandOrFoot: z.string().max(40).nullable().optional(),
    })
    .optional(),
  availabilityForTrials: z.boolean().optional(),
  visibility: z.enum(["public_summary", "professionals_only", "private"]).optional(),
  hiddenFields: z.array(z.string()).optional(),
  exposure: z
    .object({
      documentedCompetitions: z.number().min(0).max(500).nullable().optional(),
      opportunitiesReceived: z.number().min(0).max(100).nullable().optional(),
      selfReportedExposure: z.enum(["low", "moderate", "high", "unknown"]).optional(),
    })
    .optional(),
  onboardingStep: z.number().min(1).max(8).optional(),
  onboardingCompleted: z.boolean().optional(),
});

function computeCompletionPct(p: {
  fullName?: string;
  state?: string;
  city?: string;
  sports?: string[];
  rolesBySport?: Record<string, string>;
  bio?: string;
  competitionLevel?: string;
  onboardingCompleted?: boolean;
}): number {
  let score = 15;
  if (p.fullName) score += 10;
  if (p.state && p.city) score += 15;
  if (p.sports && p.sports.length > 0) score += 15;
  if (p.rolesBySport && Object.keys(p.rolesBySport).length > 0) score += 15;
  if (p.competitionLevel) score += 10;
  if (p.bio && p.bio.length >= 20) score += 10;
  if (p.onboardingCompleted) score += 10;
  return Math.min(100, score);
}

async function assertProfileViewAccess(
  profile: { userId: { toString(): string }; visibility: string },
  req: Request
): Promise<boolean> {
  const viewer = req.user;
  const isOwner = viewer?.userId === profile.userId.toString();
  const isAdmin = viewer?.role === "admin";
  if (isOwner || isAdmin) return true;

  if (profile.visibility === "private") {
    throw new AppError(403, ErrorCodes.FORBIDDEN, "This athlete profile is private");
  }
  if (profile.visibility === "professionals_only") {
    if (!viewer || !["coach", "scout", "organization"].includes(viewer.role)) {
      throw new AppError(
        403,
        ErrorCodes.FORBIDDEN,
        "Only authorized sports professionals may view this profile"
      );
    }
    if (viewer.role === "coach" || viewer.role === "scout") {
      const prof = await ProfessionalProfileModel.findOne({ userId: viewer.userId }).lean();
      if (!prof || prof.verificationStatus !== "approved") {
        throw new AppError(
          403,
          ErrorCodes.FORBIDDEN,
          "Your professional account must be verified before viewing restricted athlete profiles"
        );
      }
    } else if (viewer.role === "organization") {
      const org = await OrganizationModel.findOne({ ownerUserId: viewer.userId }).lean();
      if (!org || org.verificationStatus !== "approved") {
        throw new AppError(
          403,
          ErrorCodes.FORBIDDEN,
          "Your organization must be verified before viewing restricted athlete profiles"
        );
      }
    }
  }
  return false;
}

function redactPublicFields(
  profile: Record<string, unknown>,
  isOwnerOrAdmin: boolean
): Record<string, unknown> {
  if (isOwnerOrAdmin) return profile;
  const copy = { ...profile };
  const hidden = new Set((profile.hiddenFields as string[]) ?? []);
  if (hidden.has("institution")) copy.institution = undefined;
  if (hidden.has("physicalMetrics")) copy.physicalMetrics = undefined;
  if (hidden.has("district")) copy.district = undefined;
  if (hidden.has("city")) copy.city = undefined;
  return copy;
}

router.get(
  "/me",
  requireAuth,
  requireRole("athlete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const profile = await AthleteProfileModel.findOne({ userId: req.user!.userId }).lean();
      if (!profile) {
        throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");
      }
      const [records, achievements, evaluations] = await Promise.all([
        PerformanceRecordModel.find({
          athleteId: profile._id,
          recordStatus: { $ne: "archived" },
        })
          .sort({ performedAt: -1 })
          .limit(30)
          .lean(),
        AchievementModel.find({ athleteId: profile._id }).sort({ achievedAt: -1 }).lean(),
        AiEvaluationModel.find({ athleteId: profile._id }).sort({ evaluatedAt: -1 }).limit(10).lean(),
      ]);

      res.json(okResponse({ profile, records, achievements, evaluations }));
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  "/me",
  requireAuth,
  requireRole("athlete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updates = updateAthleteSchema.parse(req.body);
      const profile = await AthleteProfileModel.findOne({ userId: req.user!.userId });
      if (!profile) {
        throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");
      }

      Object.assign(profile, updates);
      if (updates.sports && updates.sports.length > 0 && !profile.primarySport) {
        profile.primarySport = updates.sports[0];
      }
      profile.profileCompletionPct = computeCompletionPct(profile);
      await profile.save();

      res.json(okResponse({ profile }));
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/me/achievements",
  requireAuth,
  requireRole("athlete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = z
        .object({
          title: z.string().min(2).max(160),
          sport: z.enum(["cricket", "football", "basketball", "athletics"]),
          competitionName: z.string().min(2).max(160),
          level: z.string().max(60).default("district"),
          achievedAt: z.string(),
          resultSummary: z.string().max(500).default(""),
        })
        .parse(req.body);

      const profile = await AthleteProfileModel.findOne({ userId: req.user!.userId }).lean();
      if (!profile) throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");

      const ach = await AchievementModel.create({
        athleteId: profile._id,
        userId: req.user!.userId,
        ...body,
        achievedAt: new Date(body.achievedAt),
      });
      res.status(201).json(okResponse({ achievement: ach }));
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  "/me/export",
  requireAuth,
  requireRole("athlete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const profile = await AthleteProfileModel.findOne({ userId: req.user!.userId }).lean();
      if (!profile) throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");
      const [records, achievements, evaluations, consents] = await Promise.all([
        PerformanceRecordModel.find({ athleteId: profile._id }).lean(),
        AchievementModel.find({ athleteId: profile._id }).lean(),
        AiEvaluationModel.find({ athleteId: profile._id }).lean(),
        ConsentRecordModel.find({ userId: req.user!.userId }).lean(),
      ]);
      res.json(
        okResponse({
          exportedAt: new Date().toISOString(),
          profile,
          performanceRecords: records,
          achievements,
          evaluations,
          consents,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

router.get("/", optionalAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sport = typeof req.query.sport === "string" ? req.query.sport : undefined;
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 12)));

    const filter: Record<string, unknown> = {
      visibility: "public_summary",
      onboardingCompleted: true,
    };
    if (sport) filter.sports = sport;

    const [items, total] = await Promise.all([
      AthleteProfileModel.find(filter)
        .select(
          "fullName ageGroup state city sports primarySport rolesBySport competitionLevel availabilityForTrials latestScores isSyntheticDemo"
        )
        .sort({ "latestScores.talentDiscoveryScore": -1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AthleteProfileModel.countDocuments(filter),
    ]);

    res.json(
      okResponse(items, {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      })
    );
  } catch (err) {
    next(err);
  }
});

router.get("/:id", optionalAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const profile = await AthleteProfileModel.findById(req.params.id).lean();
    if (!profile) throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");

    const isOwnerOrAdmin = await assertProfileViewAccess(profile, req);
    const [achievements, recentRecords, latestEvaluations] = await Promise.all([
      AchievementModel.find({ athleteId: profile._id }).sort({ achievedAt: -1 }).lean(),
      PerformanceRecordModel.find({ athleteId: profile._id, recordStatus: "active" })
        .sort({ performedAt: -1 })
        .limit(15)
        .lean(),
      AiEvaluationModel.find({ athleteId: profile._id }).sort({ evaluatedAt: -1 }).limit(5).lean(),
    ]);

    res.json(
      okResponse({
        profile: redactPublicFields(profile as unknown as Record<string, unknown>, isOwnerOrAdmin),
        achievements,
        recentRecords,
        latestEvaluations,
      })
    );
  } catch (err) {
    next(err);
  }
});

router.get("/:id/pdf", optionalAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const profile = await AthleteProfileModel.findById(req.params.id).lean();
    if (!profile) throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");
    const isOwnerOrAdmin = await assertProfileViewAccess(profile, req);

    const [records, achievements] = await Promise.all([
      PerformanceRecordModel.find({ athleteId: profile._id, recordStatus: "active" })
        .sort({ performedAt: -1 })
        .limit(15)
        .lean(),
      AchievementModel.find({ athleteId: profile._id }).sort({ achievedAt: -1 }).lean(),
    ]);

    const cleanProfile = redactPublicFields(
      profile as unknown as Record<string, unknown>,
      isOwnerOrAdmin
    );
    const pdfBuffer = await generateAthleteProfilePdfBuffer(
      cleanProfile,
      records as unknown as Array<Record<string, unknown>>,
      achievements as unknown as Array<Record<string, unknown>>
    );

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="athletiq-portfolio-${profile._id.toString()}.pdf"`
    );
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

router.get(
  "/:id/performance",
  optionalAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const profile = await AthleteProfileModel.findById(req.params.id).lean();
      if (!profile) throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");
      await assertProfileViewAccess(profile, req);

      const records = await PerformanceRecordModel.find({
        athleteId: profile._id,
        recordStatus: { $ne: "archived" },
      })
        .sort({ performedAt: -1 })
        .lean();
      res.json(okResponse({ records }));
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  "/:id/evaluations",
  optionalAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const profile = await AthleteProfileModel.findById(req.params.id).lean();
      if (!profile) throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");
      await assertProfileViewAccess(profile, req);

      const evaluations = await AiEvaluationModel.find({ athleteId: profile._id })
        .sort({ evaluatedAt: -1 })
        .lean();
      res.json(okResponse({ evaluations }));
    } catch (err) {
      next(err);
    }
  }
);

export default router;
