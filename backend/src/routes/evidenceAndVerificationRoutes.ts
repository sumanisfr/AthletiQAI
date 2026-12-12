import { Router, type Request, type Response, type NextFunction } from "express";
import multer from "multer";
import { z } from "zod";
import { env } from "../config/env.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  AthleteProfileModel,
  OrganizationModel,
  ProfessionalProfileModel,
} from "../models/Profiles.js";
import { AchievementModel, PerformanceRecordModel } from "../models/Performance.js";
import {
  EvidenceDocumentModel,
  VerificationEventModel,
  VerificationRequestModel,
} from "../models/VerificationAndMedia.js";
import { pushNotification, recordAudit } from "../services/auditService.js";
import {
  computeSha256,
  getSignedDownloadUrl,
  sanitizeFilename,
  savePrivateObject,
  validateMagicBytes,
} from "../services/storageService.js";
import {
  assertApprovedProfessionalOrAdmin,
  assertCanViewAthleteProfile,
} from "../utils/accessControl.js";
import { AppError, ErrorCodes, okResponse } from "../utils/errors.js";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: Math.min(15, env.maxUploadSizeMb) * 1024 * 1024 },
});

router.post(
  "/evidence",
  requireAuth,
  requireRole("athlete"),
  upload.single("file"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) {
        throw new AppError(400, ErrorCodes.UPLOAD_VALIDATION_FAILED, "Evidence file is required");
      }
      const body = z
        .object({
          title: z.string().min(2).max(160),
          documentType: z.enum([
            "certificate",
            "competition_result",
            "achievement",
            "fitness_assessment",
            "performance_sheet",
          ]),
          sport: z.enum(["cricket", "football", "basketball", "athletics"]),
        })
        .parse(req.body);

      validateMagicBytes(req.file.buffer, req.file.mimetype, "evidence");
      const sha256Hash = computeSha256(req.file.buffer);

      const athlete = await AthleteProfileModel.findOne({ userId: req.user!.userId }).lean();
      if (!athlete) throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");

      const duplicate = await EvidenceDocumentModel.findOne({ sha256Hash }).lean();
      const safeName = sanitizeFilename(req.file.originalname);
      const storageKey = `evidence/${athlete._id.toString()}/${Date.now()}-${safeName}`;
      await savePrivateObject(storageKey, req.file.buffer, req.file.mimetype);

      const doc = await EvidenceDocumentModel.create({
        athleteId: athlete._id,
        userId: req.user!.userId,
        title: body.title,
        documentType: body.documentType,
        sport: body.sport,
        storageKey,
        originalFilename: safeName,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        sha256Hash,
        duplicateFileDetected: Boolean(duplicate),
        sharingEnabled: true,
        verificationCategory: "self_reported",
        verificationStatus: "pending_review",
      });

      res.status(201).json(
        okResponse({
          document: doc,
          duplicateWarning: duplicate
            ? "An identical file checksum already exists in the system; flagged for verifier review."
            : null,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

router.get("/evidence", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (req.user!.role === "athlete") {
      const docs = await EvidenceDocumentModel.find({ userId: req.user!.userId })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
      res.json(okResponse({ documents: docs }));
      return;
    }

    await assertApprovedProfessionalOrAdmin(req);
    const docs = await EvidenceDocumentModel.find({ sharingEnabled: true })
      .populate("athleteId", "visibility fullName")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    const visibleDocs = docs.filter((d) => {
      const ath = d.athleteId as unknown as { visibility?: string } | null;
      return req.user!.role === "admin" || (ath && ath.visibility !== "private");
    });
    res.json(okResponse({ documents: visibleDocs }));
  } catch (err) {
    next(err);
  }
});

router.get("/evidence/:id", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await EvidenceDocumentModel.findById(req.params.id).lean();
    if (!doc) throw new AppError(404, ErrorCodes.NOT_FOUND, "Evidence document not found");

    const isOwner = doc.userId.toString() === req.user!.userId;
    const isAdmin = req.user!.role === "admin";
    if (!isOwner && !isAdmin) {
      if (!doc.sharingEnabled) {
        throw new AppError(403, ErrorCodes.FORBIDDEN, "Document sharing has been revoked");
      }
      const athlete = await AthleteProfileModel.findById(doc.athleteId).lean();
      if (!athlete) throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");
      await assertCanViewAthleteProfile(athlete, req);
    }

    const signedUrl = await getSignedDownloadUrl(doc.storageKey, 300);
    res.json(okResponse({ document: doc, signedUrl }));
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/evidence/:id/sharing",
  requireAuth,
  requireRole("athlete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { sharingEnabled } = z.object({ sharingEnabled: z.boolean() }).parse(req.body);
      const doc = await EvidenceDocumentModel.findById(req.params.id);
      if (!doc) throw new AppError(404, ErrorCodes.NOT_FOUND, "Document not found");
      if (doc.userId.toString() !== req.user!.userId) {
        throw new AppError(403, ErrorCodes.FORBIDDEN, "Ownership required");
      }
      doc.sharingEnabled = sharingEnabled;
      await doc.save();
      res.json(okResponse({ document: doc }));
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/verifications",
  requireAuth,
  requireRole("athlete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = z
        .object({
          targetType: z.enum(["performance_record", "evidence_document", "achievement"]),
          targetId: z.string(),
          requestedCategory: z.enum([
            "coach_verified",
            "academy_verified",
            "tournament_verified",
            "admin_verified",
          ]),
        })
        .parse(req.body);

      const athlete = await AthleteProfileModel.findOne({ userId: req.user!.userId }).lean();
      if (!athlete) throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");

      let targetVersion = 1;
      if (body.targetType === "performance_record") {
        const rec = await PerformanceRecordModel.findById(body.targetId).lean();
        if (!rec || rec.userId.toString() !== req.user!.userId) {
          throw new AppError(404, ErrorCodes.NOT_FOUND, "Performance record not found");
        }
        targetVersion = rec.version;
      } else if (body.targetType === "evidence_document") {
        const doc = await EvidenceDocumentModel.findById(body.targetId).lean();
        if (!doc || doc.userId.toString() !== req.user!.userId) {
          throw new AppError(404, ErrorCodes.NOT_FOUND, "Evidence document not found");
        }
        targetVersion = doc.version;
      } else {
        const ach = await AchievementModel.findById(body.targetId).lean();
        if (!ach || ach.userId.toString() !== req.user!.userId) {
          throw new AppError(404, ErrorCodes.NOT_FOUND, "Achievement not found");
        }
      }

      const existingPending = await VerificationRequestModel.findOne({
        targetType: body.targetType,
        targetId: body.targetId,
        targetVersion,
        status: "pending_review",
      }).lean();
      if (existingPending) {
        res.status(200).json(okResponse({ verificationRequest: existingPending }));
        return;
      }

      const vr = await VerificationRequestModel.create({
        athleteId: athlete._id,
        athleteUserId: req.user!.userId,
        targetType: body.targetType,
        targetId: body.targetId,
        targetVersion,
        requestedCategory: body.requestedCategory,
        status: "pending_review",
      });

      res.status(201).json(okResponse({ verificationRequest: vr }));
    } catch (err) {
      next(err);
    }
  }
);

router.get("/verifications", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const statusFilter = typeof req.query.status === "string" ? req.query.status : undefined;
    const filter: Record<string, unknown> = {};
    if (statusFilter) filter.status = statusFilter;

    if (req.user!.role === "athlete") {
      filter.athleteUserId = req.user!.userId;
    } else if (req.user!.role === "scout") {
      throw new AppError(
        403,
        ErrorCodes.FORBIDDEN,
        "Scouts do not hold evidence verification privileges"
      );
    } else if (req.user!.role === "coach") {
      const prof = await ProfessionalProfileModel.findOne({ userId: req.user!.userId }).lean();
      if (!prof || prof.verificationStatus !== "approved" || !prof.canVerifyEvidence) {
        throw new AppError(
          403,
          ErrorCodes.FORBIDDEN,
          "Only admin-approved coaches with verification privileges may inspect the verification queue"
        );
      }
    } else if (req.user!.role === "organization") {
      const org = await OrganizationModel.findOne({ ownerUserId: req.user!.userId }).lean();
      if (!org || org.verificationStatus !== "approved" || !org.canVerifyEvidence) {
        throw new AppError(
          403,
          ErrorCodes.FORBIDDEN,
          "Only admin-approved organizations with verification privileges may inspect the verification queue"
        );
      }
    }

    const requests = await VerificationRequestModel.find(filter)
      .populate("athleteId", "fullName sports city state")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json(okResponse({ verifications: requests }));
  } catch (err) {
    next(err);
  }
});

router.post(
  "/verifications/:id/decision",
  requireAuth,
  requireRole("coach", "organization", "admin"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = z
        .object({
          decision: z.enum(["approved", "rejected", "changes_requested", "revoked"]),
          notes: z.string().max(1000).default(""),
          categoryOverride: z
            .enum(["coach_verified", "academy_verified", "tournament_verified", "admin_verified"])
            .optional(),
        })
        .parse(req.body);

      const vr = await VerificationRequestModel.findById(req.params.id);
      if (!vr) {
        throw new AppError(404, ErrorCodes.NOT_FOUND, "Verification request not found");
      }

      if (vr.athleteUserId.toString() === req.user!.userId) {
        throw new AppError(
          403,
          ErrorCodes.SELF_VERIFICATION_FORBIDDEN,
          "Users cannot verify their own records or evidence"
        );
      }

      // Check authorized verification privileges
      if (req.user!.role === "coach") {
        const prof = await ProfessionalProfileModel.findOne({ userId: req.user!.userId }).lean();
        if (!prof || prof.verificationStatus !== "approved" || !prof.canVerifyEvidence) {
          throw new AppError(
            403,
            ErrorCodes.FORBIDDEN,
            "Coach account is not authorized to verify athlete evidence"
          );
        }
      } else if (req.user!.role === "organization") {
        const org = await OrganizationModel.findOne({ ownerUserId: req.user!.userId }).lean();
        if (!org || org.verificationStatus !== "approved" || !org.canVerifyEvidence) {
          throw new AppError(
            403,
            ErrorCodes.FORBIDDEN,
            "Organization is not authorized to verify athlete evidence"
          );
        }
      }

      const previousStatus = vr.status;
      const finalCategory =
        body.categoryOverride ??
        (req.user!.role === "admin"
          ? "admin_verified"
          : req.user!.role === "organization"
            ? "academy_verified"
            : vr.requestedCategory);

      vr.status = body.decision;
      vr.reviewerId = req.user!.userId as unknown as typeof vr.reviewerId;
      vr.reviewerRole = req.user!.role;
      vr.reviewNotes = body.notes;
      vr.reviewedAt = new Date();
      await vr.save();

      await VerificationEventModel.create({
        verificationRequestId: vr._id,
        targetType: vr.targetType,
        targetId: vr.targetId,
        targetVersion: vr.targetVersion,
        athleteId: vr.athleteId,
        verifierId: req.user!.userId,
        verifierRole: req.user!.role,
        verificationCategory: finalCategory,
        previousStatus,
        newStatus: body.decision,
        notes: body.notes,
      });

      const appliedCategory =
        body.decision === "approved"
          ? finalCategory
          : body.decision === "revoked"
            ? "self_reported"
            : undefined;

      const updateFields: Record<string, unknown> = {
        verificationStatus: body.decision,
      };
      if (appliedCategory) {
        updateFields.verificationCategory = appliedCategory;
      }

      if (vr.targetType === "performance_record") {
        await PerformanceRecordModel.findByIdAndUpdate(vr.targetId, { $set: updateFields });
      } else if (vr.targetType === "evidence_document") {
        await EvidenceDocumentModel.findByIdAndUpdate(vr.targetId, { $set: updateFields });
      } else if (vr.targetType === "achievement") {
        await AchievementModel.findByIdAndUpdate(vr.targetId, { $set: updateFields });
      }

      await pushNotification({
        userId: vr.athleteUserId.toString(),
        type: "verification_decision",
        title: `Verification ${body.decision.replace("_", " ")}`,
        body: body.notes || `Your ${vr.targetType.replace("_", " ")} verification is now ${body.decision}.`,
        link: "/performance",
      });

      await recordAudit({
        actorId: req.user!.userId,
        actorRole: req.user!.role,
        action: "VERIFICATION_DECISION",
        targetType: vr.targetType,
        targetId: vr.targetId.toString(),
        details: { decision: body.decision, category: finalCategory },
      });

      res.json(okResponse({ verificationRequest: vr }));
    } catch (err) {
      next(err);
    }
  }
);

export default router;
