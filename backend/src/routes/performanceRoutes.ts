import { parse } from "csv-parse/sync";
import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { AthleteProfileModel } from "../models/Profiles.js";
import { AiEvaluationModel, PerformanceRecordModel } from "../models/Performance.js";
import { UserModel } from "../models/User.js";
import { validateRecordWithAi } from "../services/aiClient.js";
import { recordAudit } from "../services/auditService.js";
import { assertCanViewAthleteProfile } from "../utils/accessControl.js";
import { AppError, ErrorCodes, okResponse } from "../utils/errors.js";

const router = Router();

const createPerformanceSchema = z.object({
  sport: z.enum(["cricket", "football", "basketball", "athletics"]),
  position: z.string().min(1).max(60),
  performedAt: z.string(),
  competitionName: z.string().min(2).max(160),
  competitionLevel: z
    .enum(["practice", "school_college", "district", "state", "national"])
    .default("school_college"),
  location: z.string().max(160).default(""),
  metrics: z.record(z.unknown()),
  evidenceIds: z.array(z.string()).optional(),
  sourceOfInfo: z.string().max(80).default("athlete_entry"),
});

router.post(
  "/",
  requireAuth,
  requireRole("athlete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const idempotencyKey = req.header("idempotency-key")?.trim();
      if (idempotencyKey) {
        const existingIdem = await PerformanceRecordModel.findOne({
          userId: req.user!.userId,
          idempotencyKey,
        }).lean();
        if (existingIdem) {
          res.status(200).json(okResponse({ record: existingIdem, idempotentReplay: true }));
          return;
        }
      }

      const body = createPerformanceSchema.parse(req.body);
      const performedDate = new Date(body.performedAt);
      if (Number.isNaN(performedDate.getTime())) {
        throw new AppError(400, ErrorCodes.VALIDATION_ERROR, "Invalid performedAt date");
      }

      const [athlete, user, priorRecords] = await Promise.all([
        AthleteProfileModel.findOne({ userId: req.user!.userId }),
        UserModel.findById(req.user!.userId).select("dateOfBirth").lean(),
        PerformanceRecordModel.find({
          userId: req.user!.userId,
          sport: body.sport,
          position: body.position,
          recordStatus: { $ne: "archived" },
        })
          .select("sport position performedAt metrics")
          .lean(),
      ]);

      if (!athlete) {
        throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");
      }

      const validation = await validateRecordWithAi({
        sport: body.sport,
        position: body.position,
        metrics: body.metrics,
        performedAt: performedDate.toISOString(),
        dateOfBirth: user?.dateOfBirth ? user.dateOfBirth.toISOString() : null,
        existingRecords: priorRecords.map((r) => ({
          sport: r.sport,
          position: r.position,
          performedAt: r.performedAt.toISOString(),
          metrics: r.metrics,
        })),
      });

      if (!validation.valid) {
        throw new AppError(
          400,
          ErrorCodes.INVALID_SPORT_METRICS,
          validation.errors.join("; "),
          validation.errors
        );
      }

      const anomalyFlags = validation.anomalyCheck?.flags ?? [];
      const hasHardFlag = anomalyFlags.some(
        (f) => f.code === "DATE_PRECEDES_BIRTH" || f.code === "FUTURE_PERFORMANCE_DATE"
      );
      if (hasHardFlag) {
        throw new AppError(
          400,
          ErrorCodes.VALIDATION_ERROR,
          anomalyFlags.map((f) => f.message).join("; "),
          anomalyFlags
        );
      }

      const isDuplicate = anomalyFlags.some((f) => f.code === "DUPLICATE_PERFORMANCE_RECORD");
      if (isDuplicate) {
        throw new AppError(
          409,
          ErrorCodes.DUPLICATE_SUBMISSION,
          "Duplicate performance record detected for the same sport, position, date, and metrics."
        );
      }

      const record = await PerformanceRecordModel.create({
        athleteId: athlete._id,
        userId: req.user!.userId,
        sport: body.sport,
        position: body.position,
        performedAt: performedDate,
        competitionName: body.competitionName,
        competitionLevel: body.competitionLevel,
        location: body.location,
        metrics: body.metrics,
        derivedMetrics: validation.enrichedMetrics,
        evidenceIds: body.evidenceIds ?? [],
        sourceOfInfo: body.sourceOfInfo,
        verificationCategory: "self_reported",
        verificationStatus: "pending_review",
        anomalyFlags,
        recordStatus: validation.anomalyCheck?.requiresHumanReview ? "flagged" : "active",
        evaluationOutdated: true,
        version: 1,
        idempotencyKey: idempotencyKey || undefined,
      });

      // Ensure sport/role appears on athlete profile
      if (!athlete.sports.includes(body.sport)) {
        athlete.sports.push(body.sport);
      }
      if (!athlete.rolesBySport?.[body.sport]) {
        athlete.rolesBySport = { ...(athlete.rolesBySport ?? {}), [body.sport]: body.position };
      }
      if (!athlete.primarySport) athlete.primarySport = body.sport;
      await athlete.save();

      await AiEvaluationModel.updateMany(
        { athleteId: athlete._id, sport: body.sport, position: body.position },
        { $set: { outdated: true } }
      );

      res.status(201).json(okResponse({ record, anomalyFlags }));
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/import",
  requireAuth,
  requireRole("athlete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { csvContent, sport, position } = z
        .object({
          csvContent: z.string().min(5).max(500000),
          sport: z.enum(["cricket", "football", "basketball", "athletics"]),
          position: z.string().min(1),
        })
        .parse(req.body);

      const athlete = await AthleteProfileModel.findOne({ userId: req.user!.userId });
      if (!athlete) throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");

      const rows = parse(csvContent, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as Array<Record<string, string>>;

      if (rows.length > 100) {
        throw new AppError(400, ErrorCodes.VALIDATION_ERROR, "Maximum 100 rows per CSV import");
      }

      const inserted: unknown[] = [];
      const rowErrors: Array<{ row: number; errors: string[] }> = [];

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const performedAt = row.performedAt || row.date;
        const competitionName = row.competitionName || row.competition || "Imported Session";
        const competitionLevel = (row.competitionLevel as "school_college") || "school_college";
        const location = row.location || "";

        const metrics: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(row)) {
          if (
            ["performedAt", "date", "competitionName", "competition", "competitionLevel", "location"].includes(
              k
            )
          ) {
            continue;
          }
          if (v !== "") {
            const num = Number(v);
            metrics[k] = Number.isNaN(num) ? v : num;
          }
        }

        const dt = new Date(performedAt);
        if (!performedAt || Number.isNaN(dt.getTime())) {
          rowErrors.push({ row: i + 1, errors: ["Invalid or missing performedAt date"] });
          continue;
        }

        const validation = await validateRecordWithAi({
          sport,
          position,
          metrics,
          performedAt: dt.toISOString(),
          existingRecords: [],
        });

        if (!validation.valid) {
          rowErrors.push({ row: i + 1, errors: validation.errors });
          continue;
        }

        const created = await PerformanceRecordModel.create({
          athleteId: athlete._id,
          userId: req.user!.userId,
          sport,
          position,
          performedAt: dt,
          competitionName,
          competitionLevel,
          location,
          metrics,
          derivedMetrics: validation.enrichedMetrics,
          sourceOfInfo: "csv_import",
          verificationCategory: "self_reported",
          verificationStatus: "pending_review",
          anomalyFlags: validation.anomalyCheck?.flags ?? [],
          evaluationOutdated: true,
        });
        inserted.push(created);
      }

      if (inserted.length > 0) {
        await AiEvaluationModel.updateMany(
          { athleteId: athlete._id, sport, position },
          { $set: { outdated: true } }
        );
      }

      res.status(200).json(
        okResponse({
          totalRows: rows.length,
          insertedCount: inserted.length,
          errorCount: rowErrors.length,
          rowErrors,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

router.get("/:id", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const record = await PerformanceRecordModel.findById(req.params.id).lean();
    if (!record) throw new AppError(404, ErrorCodes.NOT_FOUND, "Performance record not found");

    const isOwner = record.userId.toString() === req.user!.userId;
    if (!isOwner && req.user!.role !== "admin") {
      const athlete = await AthleteProfileModel.findById(record.athleteId).lean();
      if (!athlete) throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");
      await assertCanViewAthleteProfile(athlete, req);
    }
    res.json(okResponse({ record }));
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/:id",
  requireAuth,
  requireRole("athlete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const record = await PerformanceRecordModel.findById(req.params.id);
      if (!record) throw new AppError(404, ErrorCodes.NOT_FOUND, "Performance record not found");
      if (record.userId.toString() !== req.user!.userId) {
        throw new AppError(403, ErrorCodes.FORBIDDEN, "You can only edit your own records");
      }

      const patchSchema = createPerformanceSchema.partial();
      const updates = patchSchema.parse(req.body);

      const newSport = updates.sport ?? record.sport;
      const newPosition = updates.position ?? record.position;
      const newMetrics = updates.metrics ?? record.metrics;
      const newDate = updates.performedAt ? new Date(updates.performedAt) : record.performedAt;

      const materialChange =
        Boolean(updates.sport && updates.sport !== record.sport) ||
        Boolean(updates.position && updates.position !== record.position) ||
        Boolean(updates.metrics) ||
        Boolean(updates.performedAt);

      const validation = await validateRecordWithAi({
        sport: newSport,
        position: newPosition,
        metrics: newMetrics,
        performedAt: newDate.toISOString(),
        existingRecords: [],
      });

      if (!validation.valid) {
        throw new AppError(
          400,
          ErrorCodes.INVALID_SPORT_METRICS,
          validation.errors.join("; "),
          validation.errors
        );
      }

      record.sport = newSport;
      record.position = newPosition;
      record.metrics = newMetrics;
      record.derivedMetrics = validation.enrichedMetrics;
      record.performedAt = newDate;
      if (updates.competitionName) record.competitionName = updates.competitionName;
      if (updates.competitionLevel) record.competitionLevel = updates.competitionLevel;
      if (updates.location !== undefined) record.location = updates.location;

      if (materialChange) {
        record.version += 1;
        record.evaluationOutdated = true;
        // Material change invalidates prior third-party verification and requires re-review
        if (record.verificationStatus === "approved") {
          record.verificationCategory = "self_reported";
          record.verificationStatus = "pending_review";
        }
      }
      await record.save();

      await AiEvaluationModel.updateMany(
        { athleteId: record.athleteId, sport: record.sport, position: record.position },
        { $set: { outdated: true } }
      );

      await recordAudit({
        actorId: req.user!.userId,
        actorRole: req.user!.role,
        action: "PERFORMANCE_RECORD_UPDATED",
        targetType: "performance_record",
        targetId: record._id.toString(),
        details: { version: record.version, materialChange },
      });

      res.json(okResponse({ record }));
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  "/:id",
  requireAuth,
  requireRole("athlete", "admin"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const record = await PerformanceRecordModel.findById(req.params.id);
      if (!record) throw new AppError(404, ErrorCodes.NOT_FOUND, "Performance record not found");
      if (
        req.user!.role !== "admin" &&
        record.userId.toString() !== req.user!.userId
      ) {
        throw new AppError(403, ErrorCodes.FORBIDDEN, "Not authorized to delete this record");
      }

      record.recordStatus = "archived";
      record.evaluationOutdated = true;
      await record.save();

      await AiEvaluationModel.updateMany(
        { athleteId: record.athleteId, sport: record.sport, position: record.position },
        { $set: { outdated: true } }
      );

      res.json(okResponse({ archived: true, id: record._id.toString() }));
    } catch (err) {
      next(err);
    }
  }
);

export default router;
