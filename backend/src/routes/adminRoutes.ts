import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { getDatabaseHealth } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  AthleteProfileModel,
  OrganizationModel,
  ProfessionalProfileModel,
} from "../models/Profiles.js";
import { PerformanceRecordModel } from "../models/Performance.js";
import { ScoringConfigurationModel, SportModel } from "../models/SportsAndScoring.js";
import { AuditLogModel, RefreshSessionModel, UserModel } from "../models/User.js";
import { AnalysisJobModel, VerificationRequestModel } from "../models/VerificationAndMedia.js";
import { UserReportModel } from "../models/DiscoveryAndNetworking.js";
import { checkAiHealth } from "../services/aiClient.js";
import { pushNotification, recordAudit } from "../services/auditService.js";
import { escapeRegex } from "../utils/accessControl.js";
import { AppError, ErrorCodes, okResponse } from "../utils/errors.js";

const router = Router();

router.use(requireAuth, requireRole("admin"));

router.get("/dashboard", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [
      totalUsers,
      activeUsers,
      athleteCount,
      pendingProfs,
      pendingOrgs,
      pendingVerifications,
      flaggedRecords,
      openReports,
      sportDist,
      recentJobs,
    ] = await Promise.all([
      UserModel.countDocuments(),
      UserModel.countDocuments({ status: "active" }),
      AthleteProfileModel.countDocuments(),
      ProfessionalProfileModel.countDocuments({ verificationStatus: "pending_review" }),
      OrganizationModel.countDocuments({ verificationStatus: "pending_review" }),
      VerificationRequestModel.countDocuments({ status: "pending_review" }),
      PerformanceRecordModel.countDocuments({ recordStatus: "flagged" }),
      UserReportModel.countDocuments({ status: "open" }),
      AthleteProfileModel.aggregate([
        { $unwind: "$sports" },
        { $group: { _id: "$sports", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      AnalysisJobModel.find().sort({ createdAt: -1 }).limit(10).lean(),
    ]);

    res.json(
      okResponse({
        metrics: {
          totalUsers,
          activeUsers,
          athleteCount,
          pendingProfessionals: pendingProfs + pendingOrgs,
          pendingVerifications,
          flaggedRecords,
          openReports,
        },
        sportDistribution: sportDist.map((s) => ({ sport: s._id, count: s.count })),
        recentJobs,
      })
    );
  } catch (err) {
    next(err);
  }
});

router.get("/users", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : undefined;
    const role = typeof req.query.role === "string" ? req.query.role : undefined;
    const filter: Record<string, unknown> = {};
    if (role) filter.role = role;
    if (q) {
      const safeRegex = new RegExp(escapeRegex(q), "i");
      filter.$or = [{ fullName: safeRegex }, { email: safeRegex }];
    }
    const users = await UserModel.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    res.json(okResponse({ users }));
  } catch (err) {
    next(err);
  }
});

router.patch("/users/:id/status", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { status, reason } = z
      .object({
        status: z.enum(["active", "suspended"]),
        reason: z.string().max(500).default(""),
      })
      .parse(req.body);

    if (req.params.id === req.user!.userId) {
      throw new AppError(400, ErrorCodes.VALIDATION_ERROR, "Cannot suspend your own admin account");
    }

    const user = await UserModel.findById(req.params.id);
    if (!user) throw new AppError(404, ErrorCodes.NOT_FOUND, "User not found");

    user.status = status;
    await user.save();
    if (status === "suspended") {
      await RefreshSessionModel.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    }

    await recordAudit({
      actorId: req.user!.userId,
      actorRole: "admin",
      action: `USER_STATUS_${status.toUpperCase()}`,
      targetType: "user",
      targetId: user._id.toString(),
      details: { reason },
    });

    res.json(okResponse({ user }));
  } catch (err) {
    next(err);
  }
});

router.get("/professionals/pending", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [professionals, organizations] = await Promise.all([
      ProfessionalProfileModel.find({ verificationStatus: "pending_review" }).lean(),
      OrganizationModel.find({ verificationStatus: "pending_review" }).lean(),
    ]);
    res.json(okResponse({ professionals, organizations }));
  } catch (err) {
    next(err);
  }
});

router.post(
  "/professionals/:id/decision",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { kind, decision, canVerifyEvidence } = z
        .object({
          kind: z.enum(["professional", "organization"]),
          decision: z.enum(["approved", "rejected"]),
          canVerifyEvidence: z.boolean().default(true),
        })
        .parse(req.body);

      if (kind === "professional") {
        const prof = await ProfessionalProfileModel.findById(req.params.id);
        if (!prof) throw new AppError(404, ErrorCodes.NOT_FOUND, "Professional profile not found");
        prof.verificationStatus = decision;
        prof.canVerifyEvidence = decision === "approved" && canVerifyEvidence;
        prof.verifiedByAdminId = req.user!.userId as unknown as typeof prof.verifiedByAdminId;
        prof.verifiedAt = new Date();
        await prof.save();

        await pushNotification({
          userId: prof.userId.toString(),
          type: "professional_verification",
          title: `Professional account ${decision}`,
          body:
            decision === "approved"
              ? "Your professional credentials have been approved by an administrator."
              : "Your professional verification request was rejected.",
        });
      } else {
        const org = await OrganizationModel.findById(req.params.id);
        if (!org) throw new AppError(404, ErrorCodes.NOT_FOUND, "Organization not found");
        org.verificationStatus = decision;
        org.canVerifyEvidence = decision === "approved" && canVerifyEvidence;
        await org.save();

        await pushNotification({
          userId: org.ownerUserId.toString(),
          type: "organization_verification",
          title: `Organization account ${decision}`,
          body: `Your organization verification status is now ${decision}.`,
        });
      }

      await recordAudit({
        actorId: req.user!.userId,
        actorRole: "admin",
        action: "PROFESSIONAL_VERIFICATION_DECISION",
        targetType: kind,
        targetId: req.params.id,
        details: { decision, canVerifyEvidence },
      });

      res.json(okResponse({ updated: true }));
    } catch (err) {
      next(err);
    }
  }
);

router.get("/suspicious-records", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const records = await PerformanceRecordModel.find({
      $or: [{ recordStatus: "flagged" }, { "anomalyFlags.0": { $exists: true } }],
    })
      .populate("athleteId", "fullName sports city state")
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean();
    res.json(okResponse({ records }));
  } catch (err) {
    next(err);
  }
});

router.post(
  "/suspicious-records/:id/review",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { action, notes } = z
        .object({
          action: z.enum(["clear_flag", "archive_record"]),
          notes: z.string().max(500).default(""),
        })
        .parse(req.body);

      const rec = await PerformanceRecordModel.findById(req.params.id);
      if (!rec) throw new AppError(404, ErrorCodes.NOT_FOUND, "Record not found");

      rec.recordStatus = action === "clear_flag" ? "active" : "archived";
      await rec.save();

      await recordAudit({
        actorId: req.user!.userId,
        actorRole: "admin",
        action: `SUSPICIOUS_RECORD_${action.toUpperCase()}`,
        targetType: "performance_record",
        targetId: rec._id.toString(),
        details: { notes },
      });

      res.json(okResponse({ record: rec }));
    } catch (err) {
      next(err);
    }
  }
);

router.get("/user-reports", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const reports = await UserReportModel.find().sort({ createdAt: -1 }).limit(50).lean();
    res.json(okResponse({ reports }));
  } catch (err) {
    next(err);
  }
});

router.get("/audit-logs", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const logs = await AuditLogModel.find().sort({ createdAt: -1 }).limit(100).lean();
    res.json(okResponse({ logs }));
  } catch (err) {
    next(err);
  }
});

router.get("/config", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [sports, scoringConfigs] = await Promise.all([
      SportModel.find().sort({ id: 1 }).lean(),
      ScoringConfigurationModel.find().sort({ createdAt: -1 }).lean(),
    ]);
    res.json(okResponse({ sports, scoringConfigs }));
  } catch (err) {
    next(err);
  }
});

router.get("/system-health", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [db, ai] = await Promise.all([
      Promise.resolve(getDatabaseHealth()),
      checkAiHealth(),
    ]);
    res.json(
      okResponse({
        api: { healthy: true, uptimeSec: Math.round(process.uptime()) },
        database: db,
        aiService: ai,
      })
    );
  } catch (err) {
    next(err);
  }
});

export default router;
