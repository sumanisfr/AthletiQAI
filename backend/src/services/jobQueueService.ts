import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import path from "node:path";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { AnalysisJobModel, VideoUploadModel } from "../models/VerificationAndMedia.js";
import { analyzeVideoWithAi } from "./aiClient.js";
import { runAndPersistEvaluation } from "./evaluationService.js";
import { pushNotification } from "./auditService.js";
import { ensureLocalFileForProcessing, resolveSafeLocalPath } from "./storageService.js";

let bullQueue: Queue | null = null;
let bullWorker: Worker | null = null;
let redisConn: Redis | null = null;

async function processJobById(jobId: string): Promise<void> {
  const job = await AnalysisJobModel.findById(jobId);
  if (!job || job.status === "cancelled") {
    return;
  }

  job.status = "processing";
  job.startedAt = new Date();
  job.attempts += 1;
  await job.save();

  try {
    if (job.jobType === "ai_evaluation") {
      const { athleteId, userId, sport, position } = job.payload as {
        athleteId: string;
        userId: string;
        sport: string;
        position: string;
      };
      const evalDoc = await runAndPersistEvaluation({ athleteId, userId, sport, position });
      job.status = "completed";
      job.result = { evaluationId: evalDoc._id.toString() };
      job.completedAt = new Date();
      await job.save();
    } else if (job.jobType === "video_analysis") {
      const video = await VideoUploadModel.findById(job.targetId);
      if (!video) {
        throw new Error("Video upload record not found");
      }
      if (video.analysisStatus === "cancelled") {
        job.status = "cancelled";
        await job.save();
        return;
      }
      video.analysisStatus = "processing";
      await video.save();

      const localVideoPath = await ensureLocalFileForProcessing(video.storageKey);
      const overlayKey = `overlays/${video.athleteId.toString()}/${video._id.toString()}_overlay.png`;
      const localOverlayPath = resolveSafeLocalPath(overlayKey);

      const cvResult = await analyzeVideoWithAi({
        videoPath: localVideoPath,
        analysisType: video.analysisType,
        outputOverlayPath: localOverlayPath,
      });

      const status = String(cvResult.status ?? "failed");
      video.analysisStatus =
        status === "completed" || status === "completed_low_visibility"
          ? "completed"
          : "failed";
      video.overlayStorageKey = cvResult.overlayGenerated ? overlayKey : null;
      video.analysisResult = cvResult;
      await video.save();

      job.status = video.analysisStatus === "completed" ? "completed" : "failed";
      job.result = cvResult;
      job.completedAt = new Date();
      await job.save();

      await pushNotification({
        userId: video.userId.toString(),
        type: "video_analysis",
        title:
          video.analysisStatus === "completed"
            ? "Video analysis completed"
            : "Video analysis needs attention",
        body: String(cvResult.message ?? "Your uploaded performance video was processed."),
        link: "/performance",
      });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Job processing failed";
    job.errorMessage = msg;
    if (job.jobType === "video_analysis") {
      await VideoUploadModel.findByIdAndUpdate(job.targetId, {
        $set: {
          analysisStatus: "failed",
          analysisResult: { status: "failed", message: msg },
        },
      });
    }
    job.status = "failed";
    job.completedAt = new Date();
    await job.save();
    logger.warn({ jobId, err: msg }, "Background analysis job failed");
  }
}

export function initJobQueue(): void {
  if (env.queueDriver !== "redis") {
    logger.info("Using persistent MongoDB-backed inline async job queue");
    return;
  }
  redisConn = new Redis(env.redisUrl, { maxRetriesPerRequest: null });
  bullQueue = new Queue("athletiq-jobs", { connection: redisConn });
  bullWorker = new Worker(
    "athletiq-jobs",
    async (bullJob) => {
      await processJobById(String(bullJob.data.jobId));
    },
    { connection: redisConn }
  );
  logger.info("Initialized BullMQ Redis background worker");
}

export async function closeJobQueue(): Promise<void> {
  if (bullWorker) await bullWorker.close();
  if (bullQueue) await bullQueue.close();
  if (redisConn) await redisConn.quit();
}

export async function enqueueJob(params: {
  jobType: "ai_evaluation" | "video_analysis" | "report_generation" | "batch_evaluation";
  userId: string;
  targetId: string;
  payload: Record<string, unknown>;
  runImmediately?: boolean;
}) {
  const job = await AnalysisJobModel.create({
    jobType: params.jobType,
    userId: params.userId,
    targetId: params.targetId,
    status: "queued",
    payload: params.payload,
  });

  if (env.queueDriver === "redis" && bullQueue) {
    await bullQueue.add(params.jobType, { jobId: job._id.toString() }, { attempts: 3 });
  } else if (params.runImmediately) {
    await processJobById(job._id.toString());
  } else {
    setImmediate(() => {
      void processJobById(job._id.toString());
    });
  }

  return AnalysisJobModel.findById(job._id).lean();
}
