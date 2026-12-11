import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { optionalAuth, requireAuth, requireRole } from "../middleware/auth.js";
import { messagingRateLimiter } from "../middleware/security.js";
import {
  AthleteProfileModel,
  OrganizationModel,
  ProfessionalProfileModel,
} from "../models/Profiles.js";
import {
  ApplicationModel,
  ConnectionModel,
  ConversationModel,
  MessageModel,
  NotificationModel,
  OpportunityModel,
  UserReportModel,
} from "../models/DiscoveryAndNetworking.js";
import { UserModel } from "../models/User.js";
import { getSocketIO, pushNotification } from "../services/auditService.js";
import { AppError, ErrorCodes, okResponse } from "../utils/errors.js";

const router = Router();

router.post("/connections", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = z
      .object({
        recipientUserId: z.string(),
        message: z.string().max(500).default(""),
      })
      .parse(req.body);

    if (body.recipientUserId === req.user!.userId) {
      throw new AppError(400, ErrorCodes.VALIDATION_ERROR, "Cannot connect with yourself");
    }

    const recipient = await UserModel.findById(body.recipientUserId).select("status role fullName").lean();
    if (!recipient || recipient.status !== "active") {
      throw new AppError(404, ErrorCodes.NOT_FOUND, "Recipient user not found");
    }

    const existing = await ConnectionModel.findOne({
      $or: [
        { requesterId: req.user!.userId, recipientId: body.recipientUserId },
        { requesterId: body.recipientUserId, recipientId: req.user!.userId },
      ],
    });

    if (existing) {
      if (existing.status === "blocked") {
        throw new AppError(403, ErrorCodes.FORBIDDEN, "Connection cannot be initiated");
      }
      throw new AppError(409, ErrorCodes.CONFLICT, `Connection already exists (${existing.status})`);
    }

    const conn = await ConnectionModel.create({
      requesterId: req.user!.userId,
      recipientId: body.recipientUserId,
      participants: [req.user!.userId, body.recipientUserId],
      status: "pending",
      message: body.message,
    });

    await pushNotification({
      userId: body.recipientUserId,
      type: "connection_request",
      title: "New connection request",
      body: `${req.user!.fullName} sent you a connection request.`,
      link: "/networking",
    });

    res.status(201).json(okResponse({ connection: conn }));
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/connections/:id",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { status } = z
        .object({ status: z.enum(["accepted", "declined", "cancelled", "blocked"]) })
        .parse(req.body);

      const conn = await ConnectionModel.findById(req.params.id);
      if (!conn) throw new AppError(404, ErrorCodes.NOT_FOUND, "Connection not found");

      const isRequester = conn.requesterId.toString() === req.user!.userId;
      const isRecipient = conn.recipientId.toString() === req.user!.userId;
      if (!isRequester && !isRecipient) {
        throw new AppError(403, ErrorCodes.FORBIDDEN, "Not a participant in this connection");
      }

      if ((status === "accepted" || status === "declined") && !isRecipient) {
        throw new AppError(403, ErrorCodes.FORBIDDEN, "Only the recipient may accept or decline");
      }
      if (status === "cancelled" && !isRequester) {
        throw new AppError(403, ErrorCodes.FORBIDDEN, "Only the requester may cancel");
      }

      conn.status = status;
      if (status === "blocked") {
        conn.blockedByUserId = req.user!.userId as unknown as typeof conn.blockedByUserId;
      }
      await conn.save();

      let conversation = null;
      if (status === "accepted") {
        conversation = await ConversationModel.findOneAndUpdate(
          { connectionId: conn._id },
          {
            $setOnInsert: {
              connectionId: conn._id,
              participants: conn.participants,
              lastMessageAt: new Date(),
              lastMessagePreview: "Connection accepted",
            },
          },
          { upsert: true, new: true }
        );

        await pushNotification({
          userId: conn.requesterId.toString(),
          type: "connection_accepted",
          title: "Connection accepted",
          body: `${req.user!.fullName} accepted your connection request.`,
          link: "/networking",
        });
      }

      res.json(okResponse({ connection: conn, conversation }));
    } catch (err) {
      next(err);
    }
  }
);

router.get("/connections", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const connections = await ConnectionModel.find({
      participants: req.user!.userId,
    })
      .populate("requesterId", "fullName role email")
      .populate("recipientId", "fullName role email")
      .sort({ updatedAt: -1 })
      .lean();
    res.json(okResponse({ connections }));
  } catch (err) {
    next(err);
  }
});

router.get("/conversations", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const convs = await ConversationModel.find({ participants: req.user!.userId })
      .populate("participants", "fullName role")
      .sort({ lastMessageAt: -1 })
      .lean();
    res.json(okResponse({ conversations: convs }));
  } catch (err) {
    next(err);
  }
});

router.get(
  "/conversations/:id/messages",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const conv = await ConversationModel.findById(req.params.id).lean();
      if (!conv) throw new AppError(404, ErrorCodes.NOT_FOUND, "Conversation not found");
      if (!conv.participants.some((p) => p.toString() === req.user!.userId)) {
        throw new AppError(403, ErrorCodes.FORBIDDEN, "Not a participant in this conversation");
      }

      const messages = await MessageModel.find({ conversationId: conv._id })
        .sort({ createdAt: 1 })
        .limit(100)
        .lean();

      await MessageModel.updateMany(
        { conversationId: conv._id, readBy: { $ne: req.user!.userId } },
        { $addToSet: { readBy: req.user!.userId } }
      );

      res.json(okResponse({ messages }));
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/conversations/:id/messages",
  requireAuth,
  messagingRateLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { content } = z.object({ content: z.string().min(1).max(2000) }).parse(req.body);
      const conv = await ConversationModel.findById(req.params.id);
      if (!conv) throw new AppError(404, ErrorCodes.NOT_FOUND, "Conversation not found");
      if (!conv.participants.some((p) => p.toString() === req.user!.userId)) {
        throw new AppError(403, ErrorCodes.FORBIDDEN, "Not a participant in this conversation");
      }

      const conn = await ConnectionModel.findById(conv.connectionId).lean();
      if (!conn || conn.status !== "accepted") {
        throw new AppError(
          403,
          ErrorCodes.FORBIDDEN,
          "Messaging requires an active, unblocked accepted connection"
        );
      }

      const msg = await MessageModel.create({
        conversationId: conv._id,
        senderId: req.user!.userId,
        content,
        readBy: [req.user!.userId],
      });

      conv.lastMessageAt = new Date();
      conv.lastMessagePreview = content.slice(0, 100);
      await conv.save();

      const io = getSocketIO();
      if (io) {
        io.to(`conversation:${conv._id.toString()}`).emit("message", {
          id: msg._id.toString(),
          conversationId: conv._id.toString(),
          senderId: req.user!.userId,
          senderName: req.user!.fullName,
          content: msg.content,
          createdAt: msg.createdAt,
        });
      }

      const otherUserId = conv.participants.find((p) => p.toString() !== req.user!.userId);
      if (otherUserId) {
        await pushNotification({
          userId: otherUserId.toString(),
          type: "new_message",
          title: `Message from ${req.user!.fullName}`,
          body: content.slice(0, 80),
          link: "/networking",
        });
      }

      res.status(201).json(okResponse({ message: msg }));
    } catch (err) {
      next(err);
    }
  }
);

router.get("/opportunities", optionalAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sport = typeof req.query.sport === "string" ? req.query.sport : undefined;
    const type = typeof req.query.type === "string" ? req.query.type : undefined;
    const filter: Record<string, unknown> = { status: "open" };
    if (sport) filter.sport = sport;
    if (type) filter.opportunityType = type;

    const opportunities = await OpportunityModel.find(filter)
      .sort({ deadline: 1, _id: 1 })
      .limit(50)
      .lean();
    res.json(okResponse({ opportunities }));
  } catch (err) {
    next(err);
  }
});

router.post(
  "/opportunities",
  requireAuth,
  requireRole("coach", "organization", "admin"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = z
        .object({
          title: z.string().min(4).max(160),
          opportunityType: z.enum([
            "trial",
            "academy_admission",
            "training_camp",
            "competition",
            "scholarship",
            "recruitment",
          ]),
          sport: z.enum(["cricket", "football", "basketball", "athletics"]),
          state: z.string().max(80).default(""),
          city: z.string().max(80).default(""),
          eligibility: z.string().max(200).default("Open Adult"),
          deadline: z.string(),
          eventDate: z.string(),
          description: z.string().min(10).max(3000),
          contactMethod: z.string().max(160).default("In-platform application"),
        })
        .parse(req.body);

      let organizerName = req.user!.fullName;
      let isVerifiedOrganizer = req.user!.role === "admin";
      if (req.user!.role === "coach") {
        const prof = await ProfessionalProfileModel.findOne({ userId: req.user!.userId }).lean();
        if (!prof || prof.verificationStatus !== "approved") {
          throw new AppError(
            403,
            ErrorCodes.FORBIDDEN,
            "Coach verification must be approved before publishing opportunities"
          );
        }
        isVerifiedOrganizer = true;
        if (prof.organizationName) organizerName = prof.organizationName;
      } else if (req.user!.role === "organization") {
        const org = await OrganizationModel.findOne({ ownerUserId: req.user!.userId }).lean();
        if (!org || org.verificationStatus !== "approved") {
          throw new AppError(
            403,
            ErrorCodes.FORBIDDEN,
            "Organization verification must be approved before publishing opportunities"
          );
        }
        isVerifiedOrganizer = true;
        organizerName = org.name;
      }

      const opp = await OpportunityModel.create({
        organizerUserId: req.user!.userId,
        organizerName,
        organizerRole: req.user!.role,
        ...body,
        deadline: new Date(body.deadline),
        eventDate: new Date(body.eventDate),
        isVerifiedOrganizer,
      });

      res.status(201).json(okResponse({ opportunity: opp }));
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/opportunities/:id/applications",
  requireAuth,
  requireRole("athlete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const opp = await OpportunityModel.findById(req.params.id).lean();
      if (!opp || opp.status !== "open") {
        throw new AppError(404, ErrorCodes.NOT_FOUND, "Opportunity is closed or unavailable");
      }
      if (new Date() > new Date(opp.deadline)) {
        throw new AppError(
          400,
          ErrorCodes.VALIDATION_ERROR,
          "Application deadline for this opportunity has passed"
        );
      }

      const athlete = await AthleteProfileModel.findOne({ userId: req.user!.userId }).lean();
      if (!athlete) throw new AppError(404, ErrorCodes.NOT_FOUND, "Athlete profile not found");

      const { coverNote } = z
        .object({ coverNote: z.string().max(1500).default("") })
        .parse(req.body);

      const appDoc = await ApplicationModel.create({
        opportunityId: opp._id,
        athleteId: athlete._id,
        athleteUserId: req.user!.userId,
        coverNote,
        status: "applied",
      });

      await pushNotification({
        userId: opp.organizerUserId.toString(),
        type: "opportunity_application",
        title: "New opportunity application",
        body: `${athlete.fullName} applied to "${opp.title}".`,
        link: "/opportunities",
      });

      res.status(201).json(okResponse({ application: appDoc }));
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  "/opportunities/:id/applications",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const opp = await OpportunityModel.findById(req.params.id).lean();
      if (!opp) throw new AppError(404, ErrorCodes.NOT_FOUND, "Opportunity not found");
      if (
        opp.organizerUserId.toString() !== req.user!.userId &&
        req.user!.role !== "admin"
      ) {
        throw new AppError(403, ErrorCodes.FORBIDDEN, "Only the organizer may review applicants");
      }

      const applications = await ApplicationModel.find({ opportunityId: opp._id })
        .populate("athleteId", "fullName sports rolesBySport state city latestScores")
        .sort({ createdAt: -1 })
        .lean();
      res.json(okResponse({ applications }));
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  "/opportunities/organizer/summary",
  requireAuth,
  requireRole("coach", "organization", "admin"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgFilter =
        req.user!.role === "admin"
          ? {}
          : { organizerUserId: req.user!.userId };
      const opportunities = await OpportunityModel.find(orgFilter)
        .sort({ deadline: 1, _id: -1 })
        .limit(50)
        .lean();
      const oppIds = opportunities.map((o) => o._id);

      const applications = oppIds.length
        ? await ApplicationModel.find({ opportunityId: { $in: oppIds } })
            .populate("athleteId", "fullName sports rolesBySport state city latestScores")
            .populate("opportunityId", "title sport deadline eventDate")
            .sort({ createdAt: -1 })
            .limit(100)
            .lean()
        : [];

      const pipelineCounts = {
        applied: 0,
        under_review: 0,
        shortlisted: 0,
        trial_invited: 0,
        selected: 0,
        rejected: 0,
        withdrawn: 0,
      };
      for (const app of applications) {
        if (app.status in pipelineCounts) {
          pipelineCounts[app.status as keyof typeof pipelineCounts] += 1;
        }
      }

      const orgProfile =
        req.user!.role === "organization"
          ? await OrganizationModel.findOne({ ownerUserId: req.user!.userId }).lean()
          : null;

      res.json(
        okResponse({
          organization: orgProfile,
          openTrialsCount: opportunities.filter((o) => o.status === "open").length,
          totalApplicants: applications.length,
          pendingReviewsCount: pipelineCounts.applied + pipelineCounts.under_review,
          pipelineCounts,
          opportunities,
          applications,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

router.get("/my-applications", requireAuth, requireRole("athlete"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const applications = await ApplicationModel.find({ athleteUserId: req.user!.userId })
      .populate("opportunityId")
      .sort({ createdAt: -1 })
      .lean();
    res.json(okResponse({ applications }));
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/applications/:appId",
  requireAuth,
  requireRole("coach", "organization", "admin"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = z
        .object({
          status: z.enum([
            "applied",
            "under_review",
            "shortlisted",
            "trial_invited",
            "selected",
            "rejected",
            "withdrawn",
          ]),
          reviewerNotes: z.string().max(1000).optional(),
        })
        .parse(req.body);

      const appDoc = await ApplicationModel.findById(req.params.appId);
      if (!appDoc) throw new AppError(404, ErrorCodes.NOT_FOUND, "Application not found");

      const opp = await OpportunityModel.findById(appDoc.opportunityId).lean();
      if (
        opp &&
        opp.organizerUserId.toString() !== req.user!.userId &&
        req.user!.role !== "admin"
      ) {
        throw new AppError(403, ErrorCodes.FORBIDDEN, "Not authorized to update this application");
      }

      appDoc.status = body.status;
      if (body.reviewerNotes !== undefined) appDoc.reviewerNotes = body.reviewerNotes;
      await appDoc.save();

      await pushNotification({
        userId: appDoc.athleteUserId.toString(),
        type: "application_status",
        title: "Application status updated",
        body: `Your application status is now '${body.status.replace("_", " ")}'.`,
        link: "/opportunities",
      });

      res.json(okResponse({ application: appDoc }));
    } catch (err) {
      next(err);
    }
  }
);

router.get("/notifications", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const notifications = await NotificationModel.find({ userId: req.user!.userId })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    const unreadCount = await NotificationModel.countDocuments({
      userId: req.user!.userId,
      read: false,
    });
    res.json(okResponse({ notifications, unreadCount }));
  } catch (err) {
    next(err);
  }
});

router.post(
  "/notifications/read-all",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await NotificationModel.updateMany(
        { userId: req.user!.userId, read: false },
        { $set: { read: true } }
      );
      res.json(okResponse({ updated: true }));
    } catch (err) {
      next(err);
    }
  }
);

router.post("/user-reports", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = z
      .object({
        targetType: z.enum(["user", "performance_record", "evidence_document", "message"]),
        targetId: z.string(),
        reason: z.string().min(3).max(160),
        details: z.string().max(1500).default(""),
      })
      .parse(req.body);
    const report = await UserReportModel.create({
      reporterUserId: req.user!.userId,
      ...body,
    });
    res.status(201).json(okResponse({ report }));
  } catch (err) {
    next(err);
  }
});

export default router;
