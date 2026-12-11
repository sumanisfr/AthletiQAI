import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  AthleteProfileModel,
  OrganizationModel,
  ProfessionalProfileModel,
} from "../models/Profiles.js";
import { AiEvaluationModel, PerformanceRecordModel } from "../models/Performance.js";
import {
  SavedSearchModel,
  ScoutingNoteModel,
  ShortlistItemModel,
  ShortlistModel,
} from "../models/DiscoveryAndNetworking.js";
import { AppError, ErrorCodes, okResponse } from "../utils/errors.js";

const router = Router();

async function ensureDiscoveryAccess(req: Request): Promise<void> {
  const role = req.user!.role;
  if (role === "admin") return;
  if (role === "coach" || role === "scout") {
    const prof = await ProfessionalProfileModel.findOne({ userId: req.user!.userId }).lean();
    if (!prof || prof.verificationStatus !== "approved") {
      throw new AppError(
        403,
        ErrorCodes.FORBIDDEN,
        "Professional verification is pending approval before full talent discovery access is granted"
      );
    }
    return;
  }
  if (role === "organization") {
    const org = await OrganizationModel.findOne({ ownerUserId: req.user!.userId }).lean();
    if (!org || org.verificationStatus !== "approved") {
      throw new AppError(
        403,
        ErrorCodes.FORBIDDEN,
        "Organization verification is pending approval before talent discovery access is granted"
      );
    }
  }
}

router.get(
  "/athletes",
  requireAuth,
  requireRole("coach", "scout", "organization", "admin"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await ensureDiscoveryAccess(req);

      const page = Math.max(1, Number(req.query.page ?? 1));
      const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 12)));
      const sport = typeof req.query.sport === "string" ? req.query.sport : undefined;
      const position = typeof req.query.position === "string" ? req.query.position : undefined;
      const ageGroup = typeof req.query.ageGroup === "string" ? req.query.ageGroup : undefined;
      const state = typeof req.query.state === "string" ? req.query.state : undefined;
      const district = typeof req.query.district === "string" ? req.query.district : undefined;
      const city = typeof req.query.city === "string" ? req.query.city : undefined;
      const competitionLevel =
        typeof req.query.competitionLevel === "string" ? req.query.competitionLevel : undefined;
      const confidence =
        typeof req.query.confidence === "string" ? req.query.confidence : undefined;
      const emergingCategory =
        typeof req.query.emergingCategory === "string" ? req.query.emergingCategory : undefined;
      const search = typeof req.query.q === "string" ? req.query.q.trim() : undefined;
      const minPerformance = req.query.minPerformance ? Number(req.query.minPerformance) : undefined;
      const minConsistency = req.query.minConsistency ? Number(req.query.minConsistency) : undefined;
      const minImprovement = req.query.minImprovement ? Number(req.query.minImprovement) : undefined;
      const minTalentDiscovery = req.query.minTalentDiscovery
        ? Number(req.query.minTalentDiscovery)
        : undefined;
      const verifiedOnly = req.query.verifiedOnly === "true";
      const availability =
        req.query.availability === "true"
          ? true
          : req.query.availability === "false"
            ? false
            : undefined;
      const sortBy = typeof req.query.sort === "string" ? req.query.sort : "talentDiscoveryScore";

      const filter: Record<string, unknown> = {
        visibility: { $in: ["public_summary", "professionals_only"] },
      };

      if (sport) filter.sports = sport;
      if (position && sport) filter[`rolesBySport.${sport}`] = position;
      if (ageGroup) filter.ageGroup = ageGroup;
      if (state) filter.state = new RegExp(state, "i");
      if (district) filter.district = new RegExp(district, "i");
      if (city) filter.city = new RegExp(city, "i");
      if (competitionLevel) filter.competitionLevel = competitionLevel;
      if (confidence) filter["latestScores.confidenceLevel"] = confidence;
      if (emergingCategory) filter["latestScores.emergingCategory"] = emergingCategory;
      if (typeof minPerformance === "number" && !Number.isNaN(minPerformance)) {
        filter["latestScores.performanceScore"] = { $gte: minPerformance };
      }
      if (typeof minConsistency === "number" && !Number.isNaN(minConsistency)) {
        filter["latestScores.consistencyScore"] = { $gte: minConsistency };
      }
      if (typeof minImprovement === "number" && !Number.isNaN(minImprovement)) {
        filter["latestScores.improvementScore"] = { $gte: minImprovement };
      }
      if (typeof minTalentDiscovery === "number" && !Number.isNaN(minTalentDiscovery)) {
        filter["latestScores.talentDiscoveryScore"] = { $gte: minTalentDiscovery };
      }
      if (verifiedOnly) {
        filter["latestScores.verifiedRecordsCount"] = { $gt: 0 };
      }
      if (typeof availability === "boolean") {
        filter.availabilityForTrials = availability;
      }
      if (search) {
        filter.$or = [
          { fullName: new RegExp(search, "i") },
          { city: new RegExp(search, "i") },
          { district: new RegExp(search, "i") },
          { state: new RegExp(search, "i") },
          { institution: new RegExp(search, "i") },
        ];
      }

      const sortFieldMap: Record<string, Record<string, 1 | -1>> = {
        talentDiscoveryScore: { "latestScores.talentDiscoveryScore": -1, _id: 1 },
        performanceScore: { "latestScores.performanceScore": -1, _id: 1 },
        improvementScore: { "latestScores.improvementScore": -1, _id: 1 },
        consistencyScore: { "latestScores.consistencyScore": -1, _id: 1 },
        recent: { updatedAt: -1, _id: 1 },
      };
      const sortObj = sortFieldMap[sortBy] ?? sortFieldMap.talentDiscoveryScore;

      const [athletes, total] = await Promise.all([
        AthleteProfileModel.find(filter)
          .select("-hiddenFields")
          .sort(sortObj)
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        AthleteProfileModel.countDocuments(filter),
      ]);

      res.json(
        okResponse(athletes, {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  "/emerging",
  requireAuth,
  requireRole("coach", "scout", "organization", "admin"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await ensureDiscoveryAccess(req);
      const sport = typeof req.query.sport === "string" ? req.query.sport : undefined;
      const filter: Record<string, unknown> = {
        visibility: { $in: ["public_summary", "professionals_only"] },
        "latestScores.emergingCategory": {
          $in: ["emerging_talent", "rapidly_improving", "consistent_performer"],
        },
      };
      if (sport) filter.sports = sport;

      const athletes = await AthleteProfileModel.find(filter)
        .sort({
          "latestScores.improvementScore": -1,
          "latestScores.performanceScore": -1,
          _id: 1,
        })
        .limit(24)
        .lean();

      const athleteIds = athletes.map((a) => a._id);
      const latestEvals = await AiEvaluationModel.find({ athleteId: { $in: athleteIds } })
        .sort({ evaluatedAt: -1 })
        .lean();
      const evalByAthlete = new Map<string, Record<string, unknown>>();
      for (const ev of latestEvals) {
        const key = ev.athleteId.toString();
        if (!evalByAthlete.has(key)) {
          evalByAthlete.set(key, ev as unknown as Record<string, unknown>);
        }
      }

      const feed = athletes.map((a) => {
        const ev = evalByAthlete.get(a._id.toString());
        return {
          athlete: a,
          emergingClassification: ev?.emergingClassification ?? {
            category: a.latestScores?.emergingCategory,
            reasons: ["Identified via positive performance and improvement scores."],
            exposureStatus: a.exposure?.selfReportedExposure ?? "unknown",
          },
        };
      });

      res.json(okResponse({ feed }));
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/comparisons",
  requireAuth,
  requireRole("coach", "scout", "organization", "admin"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await ensureDiscoveryAccess(req);
      const { athleteIds, sport, position } = z
        .object({
          athleteIds: z.array(z.string()).min(2).max(4),
          sport: z.enum(["cricket", "football", "basketball", "athletics"]),
          position: z.string().min(1),
        })
        .parse(req.body);

      const profiles = await AthleteProfileModel.find({
        _id: { $in: athleteIds },
        visibility: { $in: ["public_summary", "professionals_only"] },
      }).lean();

      if (profiles.length < 2) {
        throw new AppError(404, ErrorCodes.NOT_FOUND, "At least two discoverable athletes required");
      }

      // Block misleading cross-event / incompatible comparisons
      const incompatible = profiles.filter(
        (p) => !p.sports.includes(sport) || (p.rolesBySport?.[sport] && p.rolesBySport[sport] !== position)
      );
      if (incompatible.length > 0 && sport === "athletics") {
        throw new AppError(
          400,
          ErrorCodes.VALIDATION_ERROR,
          "Cross-event athletics comparisons are blocked to avoid misleading scale mismatches. Select athletes competing in the same event."
        );
      }

      const comparisons = await Promise.all(
        profiles.map(async (p) => {
          const evalDoc = await AiEvaluationModel.findOne({
            athleteId: p._id,
            sport,
            position,
          })
            .sort({ evaluatedAt: -1 })
            .lean();
          const recordCount = await PerformanceRecordModel.countDocuments({
            athleteId: p._id,
            sport,
            position,
            recordStatus: "active",
          });
          return {
            athlete: p,
            evaluation: evalDoc,
            comparableRecordCount: recordCount,
            available: Boolean(evalDoc),
          };
        })
      );

      res.json(okResponse({ sport, position, comparisons }));
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/shortlists",
  requireAuth,
  requireRole("coach", "scout", "organization", "admin"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = z
        .object({
          name: z.string().min(2).max(120),
          sport: z.string().optional(),
          description: z.string().max(400).optional(),
        })
        .parse(req.body);
      const shortlist = await ShortlistModel.create({
        ownerUserId: req.user!.userId,
        ...body,
      });
      res.status(201).json(okResponse({ shortlist }));
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  "/shortlists",
  requireAuth,
  requireRole("coach", "scout", "organization", "admin"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const shortlists = await ShortlistModel.find({ ownerUserId: req.user!.userId })
        .sort({ createdAt: -1 })
        .lean();
      const items = await ShortlistItemModel.find({ ownerUserId: req.user!.userId })
        .populate("athleteId", "fullName sports rolesBySport state city latestScores")
        .lean();

      const byList = new Map<string, unknown[]>();
      for (const item of items) {
        const key = item.shortlistId.toString();
        const arr = byList.get(key) ?? [];
        arr.push(item);
        byList.set(key, arr);
      }

      res.json(
        okResponse({
          shortlists: shortlists.map((s) => ({
            ...s,
            items: byList.get(s._id.toString()) ?? [],
          })),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/shortlists/:id/items",
  requireAuth,
  requireRole("coach", "scout", "organization", "admin"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const shortlist = await ShortlistModel.findById(req.params.id).lean();
      if (!shortlist || shortlist.ownerUserId.toString() !== req.user!.userId) {
        throw new AppError(404, ErrorCodes.NOT_FOUND, "Shortlist not found");
      }
      const body = z
        .object({
          athleteId: z.string(),
          stage: z.enum(["shortlisted", "watching", "trial_invited", "selected"]).default("shortlisted"),
          priority: z.enum(["low", "medium", "high"]).default("medium"),
        })
        .parse(req.body);

      const athlete = await AthleteProfileModel.findById(body.athleteId).lean();
      if (!athlete || athlete.visibility === "private") {
        throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete not discoverable");
      }

      const item = await ShortlistItemModel.create({
        shortlistId: shortlist._id,
        ownerUserId: req.user!.userId,
        athleteId: athlete._id,
        stage: body.stage,
        priority: body.priority,
      });
      res.status(201).json(okResponse({ item }));
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  "/shortlists/:id/items/:itemId",
  requireAuth,
  requireRole("coach", "scout", "organization", "admin"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const deleted = await ShortlistItemModel.findOneAndDelete({
        _id: req.params.itemId,
        shortlistId: req.params.id,
        ownerUserId: req.user!.userId,
      });
      if (!deleted) throw new AppError(404, ErrorCodes.NOT_FOUND, "Shortlist item not found");
      res.json(okResponse({ removed: true }));
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/saved-searches",
  requireAuth,
  requireRole("coach", "scout", "organization", "admin"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = z
        .object({ name: z.string().min(2).max(100), filters: z.record(z.unknown()) })
        .parse(req.body);
      const saved = await SavedSearchModel.create({
        ownerUserId: req.user!.userId,
        ...body,
      });
      res.status(201).json(okResponse({ savedSearch: saved }));
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  "/saved-searches",
  requireAuth,
  requireRole("coach", "scout", "organization", "admin"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const searches = await SavedSearchModel.find({ ownerUserId: req.user!.userId })
        .sort({ createdAt: -1 })
        .lean();
      res.json(okResponse({ savedSearches: searches }));
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/scouting-notes",
  requireAuth,
  requireRole("coach", "scout", "organization"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = z
        .object({ athleteId: z.string(), content: z.string().min(2).max(3000) })
        .parse(req.body);
      const note = await ScoutingNoteModel.create({
        authorUserId: req.user!.userId,
        athleteId: body.athleteId,
        content: body.content,
        isPrivate: true,
      });
      res.status(201).json(okResponse({ note }));
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  "/scouting-notes/:athleteId",
  requireAuth,
  requireRole("coach", "scout", "organization"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Strictly private to authoring user
      const notes = await ScoutingNoteModel.find({
        authorUserId: req.user!.userId,
        athleteId: req.params.athleteId,
      })
        .sort({ createdAt: -1 })
        .lean();
      res.json(okResponse({ notes }));
    } catch (err) {
      next(err);
    }
  }
);

export default router;
