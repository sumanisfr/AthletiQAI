import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { AthleteProfileModel } from "../models/Profiles.js";
import { AiEvaluationModel } from "../models/Performance.js";
import { AnalysisJobModel } from "../models/VerificationAndMedia.js";
import { fetchMlModelCard } from "../services/aiClient.js";
import { runAndPersistEvaluation } from "../services/evaluationService.js";
import { enqueueJob } from "../services/jobQueueService.js";
import { assertCanViewAthleteProfile } from "../utils/accessControl.js";
import { AppError, ErrorCodes, okResponse } from "../utils/errors.js";

const router = Router();

router.post("/", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = z
      .object({
        athleteId: z.string().optional(),
        sport: z.enum(["cricket", "football", "basketball", "athletics"]),
        position: z.string().min(1),
        async: z.boolean().optional(),
      })
      .parse(req.body);

    let athlete;
    if (req.user!.role === "athlete") {
      athlete = await AthleteProfileModel.findOne({ userId: req.user!.userId }).lean();
    } else if (body.athleteId) {
      athlete = await AthleteProfileModel.findById(body.athleteId).lean();
      if (athlete) {
        await assertCanViewAthleteProfile(athlete, req);
      }
    }
    if (!athlete) {
      throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");
    }

    if (body.async) {
      const job = await enqueueJob({
        jobType: "ai_evaluation",
        userId: req.user!.userId,
        targetId: athlete._id.toString(),
        payload: {
          athleteId: athlete._id.toString(),
          userId: athlete.userId.toString(),
          sport: body.sport,
          position: body.position,
        },
      });
      res.status(202).json(okResponse({ job }));
      return;
    }

    const evaluation = await runAndPersistEvaluation({
      athleteId: athlete._id.toString(),
      userId: athlete.userId.toString(),
      sport: body.sport,
      position: body.position,
    });
    res.status(201).json(okResponse({ evaluation }));
  } catch (err) {
    next(err);
  }
});

router.get("/jobs/:id", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const job = await AnalysisJobModel.findById(req.params.id).lean();
    if (!job) throw new AppError(404, ErrorCodes.NOT_FOUND, "Job not found");
    if (job.userId.toString() !== req.user!.userId && req.user!.role !== "admin") {
      throw new AppError(403, ErrorCodes.FORBIDDEN, "Not authorized to inspect this job");
    }
    res.json(okResponse({ job }));
  } catch (err) {
    next(err);
  }
});

router.get("/ml/model-card", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const card = await fetchMlModelCard();
    res.json(okResponse({ modelCard: card }));
  } catch (err) {
    next(err);
  }
});

router.get("/:id", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const evaluation = await AiEvaluationModel.findById(req.params.id).lean();
    if (!evaluation) throw new AppError(404, ErrorCodes.NOT_FOUND, "Evaluation not found");
    if (
      evaluation.userId.toString() !== req.user!.userId &&
      req.user!.role !== "admin"
    ) {
      const athlete = await AthleteProfileModel.findById(evaluation.athleteId).lean();
      if (!athlete) throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");
      await assertCanViewAthleteProfile(athlete, req);
    }
    res.json(okResponse({ evaluation }));
  } catch (err) {
    next(err);
  }
});

router.get(
  "/:id/explanation",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const evaluation = await AiEvaluationModel.findById(req.params.id).lean();
      if (!evaluation) throw new AppError(404, ErrorCodes.NOT_FOUND, "Evaluation not found");
      if (
        evaluation.userId.toString() !== req.user!.userId &&
        req.user!.role !== "admin"
      ) {
        const athlete = await AthleteProfileModel.findById(evaluation.athleteId).lean();
        if (!athlete) throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");
        await assertCanViewAthleteProfile(athlete, req);
      }
      res.json(
        okResponse({
          evaluationId: evaluation._id.toString(),
          sport: evaluation.sport,
          position: evaluation.position,
          scores: {
            performanceScore: evaluation.performanceScore,
            consistencyScore: evaluation.consistencyScore,
            improvementScore: evaluation.improvementScore,
            talentDiscoveryScore: evaluation.talentDiscoveryScore,
          },
          confidence: evaluation.confidence,
          metricContributions: evaluation.metricContributions,
          explanation: evaluation.explanation,
          emergingClassification: evaluation.emergingClassification,
          mlTrendPrediction: evaluation.mlTrendPrediction,
          formulaVersion: evaluation.formulaVersion,
          benchmarkVersion: evaluation.benchmarkVersion,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

export default router;
