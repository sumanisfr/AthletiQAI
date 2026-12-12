import crypto from "node:crypto";
import fs from "node:fs";
import { Router, type Request, type Response, type NextFunction } from "express";
import multer from "multer";
import { z } from "zod";
import { env } from "../config/env.js";
import { optionalAuth, requireAuth, requireRole } from "../middleware/auth.js";
import { AthleteProfileModel } from "../models/Profiles.js";
import { AiEvaluationModel, PerformanceRecordModel } from "../models/Performance.js";
import { ScoutingReportModel, VideoUploadModel } from "../models/VerificationAndMedia.js";
import { enqueueJob } from "../services/jobQueueService.js";
import { generateScoutingReportPdfBuffer } from "../services/pdfService.js";
import {
  computeSha256,
  getSignedDownloadUrl,
  resolveSafeLocalPath,
  sanitizeFilename,
  savePrivateObject,
  validateMagicBytes,
  verifySignedMediaToken,
} from "../services/storageService.js";
import {
  assertApprovedProfessionalOrAdmin,
  assertCanViewAthleteProfile,
} from "../utils/accessControl.js";
import { AppError, ErrorCodes, okResponse } from "../utils/errors.js";

const router = Router();

const videoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxUploadSizeMb * 1024 * 1024 },
});

router.post(
  "/videos",
  requireAuth,
  requireRole("athlete"),
  videoUpload.single("video"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) {
        throw new AppError(400, ErrorCodes.UPLOAD_VALIDATION_FAILED, "Video file is required");
      }
      const body = z
        .object({
          title: z.string().min(2).max(160),
          sport: z.enum(["cricket", "football", "basketball", "athletics"]),
          analysisType: z.string().default("athletics_running_form"),
        })
        .parse(req.body);

      validateMagicBytes(req.file.buffer, req.file.mimetype, "video");
      const sha256Hash = computeSha256(req.file.buffer);

      const athlete = await AthleteProfileModel.findOne({ userId: req.user!.userId }).lean();
      if (!athlete) throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");

      const safeName = sanitizeFilename(req.file.originalname);
      const storageKey = `videos/${athlete._id.toString()}/${Date.now()}-${safeName}`;
      await savePrivateObject(storageKey, req.file.buffer, req.file.mimetype);

      const video = await VideoUploadModel.create({
        athleteId: athlete._id,
        userId: req.user!.userId,
        sport: body.sport,
        title: body.title,
        storageKey,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        sha256Hash,
        analysisType: body.analysisType,
        analysisStatus: "uploaded",
      });

      res.status(201).json(okResponse({ video }));
    } catch (err) {
      next(err);
    }
  }
);

router.get("/videos", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (req.user!.role === "athlete") {
      const videos = await VideoUploadModel.find({ userId: req.user!.userId })
        .sort({ createdAt: -1 })
        .limit(30)
        .lean();
      res.json(okResponse({ videos }));
      return;
    }

    await assertApprovedProfessionalOrAdmin(req);
    const videos = await VideoUploadModel.find({})
      .populate("athleteId", "visibility fullName")
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    const visibleVideos = videos.filter((v) => {
      const ath = v.athleteId as unknown as { visibility?: string } | null;
      return req.user!.role === "admin" || (ath && ath.visibility !== "private");
    });
    res.json(okResponse({ videos: visibleVideos }));
  } catch (err) {
    next(err);
  }
});

router.post(
  "/videos/:id/analyze",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const video = await VideoUploadModel.findById(req.params.id);
      if (!video) throw new AppError(404, ErrorCodes.NOT_FOUND, "Video not found");
      if (video.userId.toString() !== req.user!.userId && req.user!.role !== "admin") {
        throw new AppError(403, ErrorCodes.FORBIDDEN, "Not authorized to analyze this video");
      }

      if (typeof req.body?.analysisType === "string") {
        video.analysisType = req.body.analysisType;
      }
      video.analysisStatus = "queued";
      await video.save();

      const job = await enqueueJob({
        jobType: "video_analysis",
        userId: req.user!.userId,
        targetId: video._id.toString(),
        payload: { analysisType: video.analysisType },
        runImmediately: req.body?.sync === true,
      });

      const updatedVideo = await VideoUploadModel.findById(video._id).lean();
      res.status(202).json(okResponse({ job, video: updatedVideo }));
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/videos/:id/cancel",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const video = await VideoUploadModel.findById(req.params.id);
      if (!video) throw new AppError(404, ErrorCodes.NOT_FOUND, "Video not found");
      if (video.userId.toString() !== req.user!.userId && req.user!.role !== "admin") {
        throw new AppError(403, ErrorCodes.FORBIDDEN, "Not authorized");
      }
      video.analysisStatus = "cancelled";
      await video.save();
      res.json(okResponse({ video }));
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  "/videos/:id/analysis",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const video = await VideoUploadModel.findById(req.params.id).lean();
      if (!video) throw new AppError(404, ErrorCodes.NOT_FOUND, "Video not found");
      const isOwner = video.userId.toString() === req.user!.userId;
      if (!isOwner && req.user!.role !== "admin") {
        const athlete = await AthleteProfileModel.findById(video.athleteId).lean();
        if (!athlete) throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");
        await assertCanViewAthleteProfile(athlete, req);
      }

      const videoUrl = await getSignedDownloadUrl(video.storageKey, 300);
      const overlayUrl = video.overlayStorageKey
        ? await getSignedDownloadUrl(video.overlayStorageKey, 300)
        : null;

      res.json(okResponse({ video, videoUrl, overlayUrl }));
    } catch (err) {
      next(err);
    }
  }
);

router.post("/reports", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = z
      .object({
        evaluationId: z.string(),
        title: z.string().max(160).optional(),
      })
      .parse(req.body);

    const evaluation = await AiEvaluationModel.findById(body.evaluationId).lean();
    if (!evaluation) throw new AppError(404, ErrorCodes.NOT_FOUND, "Evaluation not found");

    const athlete = await AthleteProfileModel.findById(evaluation.athleteId).lean();
    if (!athlete) throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete not found");

    if (req.user!.role === "athlete" && athlete.userId.toString() !== req.user!.userId) {
      throw new AppError(403, ErrorCodes.FORBIDDEN, "You can only generate reports for your own profile");
    }
    if (req.user!.role !== "athlete" && req.user!.role !== "admin") {
      await assertCanViewAthleteProfile(athlete, req);
    }

    const allRecords = await PerformanceRecordModel.find({
      athleteId: athlete._id,
      recordStatus: { $ne: "archived" },
    })
      .select("verificationCategory verificationStatus")
      .lean();
    const verifiedRecordsCount = allRecords.filter(
      (r) => r.verificationCategory !== "self_reported" && r.verificationStatus === "approved"
    ).length;

    const generatedAt = new Date();
    const snapshot = {
      generatedAt: generatedAt.toISOString(),
      athlete: {
        id: athlete._id.toString(),
        fullName: athlete.fullName,
        ageGroup: athlete.ageGroup,
        city: athlete.city,
        district: athlete.district,
        state: athlete.state,
        competitionLevel: athlete.competitionLevel,
      },
      evaluation,
      explanation: evaluation.explanation,
      verifiedRecordsCount,
      totalRecordsCount: allRecords.length,
    };

    const report = await ScoutingReportModel.create({
      athleteId: athlete._id,
      evaluationId: evaluation._id,
      generatedByUserId: req.user!.userId,
      generatedByRole: req.user!.role,
      sport: evaluation.sport,
      position: evaluation.position,
      title:
        body.title ??
        `${athlete.fullName} — ${evaluation.sport.toUpperCase()} (${evaluation.position}) Scouting Report`,
      snapshot,
      generatedAt,
    });

    res.status(201).json(okResponse({ report }));
  } catch (err) {
    next(err);
  }
});

router.get("/reports", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    let filter: Record<string, unknown> = { generatedByUserId: req.user!.userId };
    if (req.user!.role === "athlete") {
      const athlete = await AthleteProfileModel.findOne({ userId: req.user!.userId }).lean();
      if (athlete) {
        filter = {
          $or: [{ athleteId: athlete._id }, { generatedByUserId: req.user!.userId }],
        };
      }
    } else if (req.user!.role === "admin") {
      filter = {};
    }

    const reports = await ScoutingReportModel.find(filter)
      .sort({ generatedAt: -1 })
      .limit(50)
      .lean();
    res.json(okResponse({ reports }));
  } catch (err) {
    next(err);
  }
});

router.get("/reports/:id", optionalAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shareToken = typeof req.query.shareToken === "string" ? req.query.shareToken : undefined;
    const report = await ScoutingReportModel.findById(req.params.id).lean();
    if (!report) throw new AppError(404, ErrorCodes.NOT_FOUND, "Report not found");

    const sharedOk =
      report.isPublicShareEnabled && shareToken && report.shareToken === shareToken;
    if (!sharedOk) {
      if (!req.user) throw new AppError(401, ErrorCodes.UNAUTHORIZED, "Authentication required");
      const athlete = await AthleteProfileModel.findById(report.athleteId).lean();
      const isAthleteOwner = athlete && athlete.userId.toString() === req.user.userId;
      const isAuthor = report.generatedByUserId.toString() === req.user.userId;
      const isAdmin = req.user.role === "admin";
      if (!isAthleteOwner && !isAuthor && !isAdmin) {
        throw new AppError(403, ErrorCodes.FORBIDDEN, "Not authorized to access this report");
      }
    }

    res.json(okResponse({ report }));
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/reports/:id/sharing",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
      const report = await ScoutingReportModel.findById(req.params.id);
      if (!report) throw new AppError(404, ErrorCodes.NOT_FOUND, "Report not found");

      const athlete = await AthleteProfileModel.findById(report.athleteId).lean();
      const isOwner =
        report.generatedByUserId.toString() === req.user!.userId ||
        athlete?.userId.toString() === req.user!.userId;
      if (!isOwner && req.user!.role !== "admin") {
        throw new AppError(403, ErrorCodes.FORBIDDEN, "Not authorized");
      }

      report.isPublicShareEnabled = enabled;
      if (enabled && !report.shareToken) {
        report.shareToken = crypto.randomBytes(18).toString("base64url");
      }
      await report.save();
      res.json(okResponse({ report }));
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  "/reports/:id/download",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const report = await ScoutingReportModel.findById(req.params.id).lean();
      if (!report) throw new AppError(404, ErrorCodes.NOT_FOUND, "Report not found");

      const athlete = await AthleteProfileModel.findById(report.athleteId).lean();
      const isAthleteOwner = athlete && athlete.userId.toString() === req.user!.userId;
      const isAuthor = report.generatedByUserId.toString() === req.user!.userId;
      if (!isAthleteOwner && !isAuthor && req.user!.role !== "admin") {
        throw new AppError(403, ErrorCodes.FORBIDDEN, "Not authorized to download this report");
      }

      const pdfBuffer = await generateScoutingReportPdfBuffer(report.snapshot);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="athletiq-scouting-report-${report._id.toString()}.pdf"`
      );
      res.send(pdfBuffer);
    } catch (err) {
      next(err);
    }
  }
);

router.get("/media/signed/:token", (req: Request, res: Response, next: NextFunction) => {
  try {
    const { storageKey } = verifySignedMediaToken(req.params.token);
    const fullPath = resolveSafeLocalPath(storageKey);
    if (!fs.existsSync(fullPath)) {
      throw new AppError(404, ErrorCodes.NOT_FOUND, "Media file not found");
    }
    res.sendFile(fullPath);
  } catch (err) {
    next(err);
  }
});

export default router;
