import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { Router, type Request, type Response, type NextFunction } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env.js";
import { sharedConstants } from "../config/schemas.js";
import { requireAuth } from "../middleware/auth.js";
import { authRateLimiter, verifyCsrfForCookieRoutes } from "../middleware/security.js";
import {
  AthleteProfileModel,
  OrganizationModel,
  ProfessionalProfileModel,
} from "../models/Profiles.js";
import {
  ConsentRecordModel,
  RefreshSessionModel,
  UserModel,
  type IUser,
  type UserRole,
} from "../models/User.js";
import { recordAudit } from "../services/auditService.js";
import { AppError, ErrorCodes, okResponse } from "../utils/errors.js";

const router = Router();

const registerSchema = z.object({
  email: z.string().email().max(180),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128)
    .regex(/[A-Z]/, "Password must include at least one uppercase letter")
    .regex(/[0-9]/, "Password must include at least one number"),
  fullName: z.string().min(2).max(120),
  role: z.enum(["athlete", "coach", "scout", "organization"]),
  dateOfBirth: z.string().optional(),
  isAdultConfirmed: z.boolean().refine((v) => v === true, {
    message: "Adult registration (18+) and consent confirmation are required in this release.",
  }),
  consentAccepted: z.boolean().refine((v) => v === true, {
    message: "You must accept the Privacy Policy and Terms of Use.",
  }),
  organizationName: z.string().max(160).optional(),
  organizationType: z
    .enum([
      "academy",
      "school",
      "college",
      "club",
      "tournament_organizer",
      "sports_organization",
    ])
    .optional(),
  credentials: z.string().max(300).optional(),
  sports: z.array(z.string()).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function sha256(val: string): string {
  return crypto.createHash("sha256").update(val).digest("hex");
}

function signAccessToken(user: IUser): string {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      email: user.email,
      fullName: user.fullName,
      type: "access",
    },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessTtl as jwt.SignOptions["expiresIn"] }
  );
}

async function issueSessionTokens(user: IUser, req: Request, res: Response, familyId?: string) {
  const accessToken = signAccessToken(user);
  const rawRefresh = crypto.randomBytes(48).toString("base64url");
  const tokenHash = sha256(rawRefresh);
  const expiresAt = new Date(Date.now() + env.jwtRefreshTtlDays * 24 * 60 * 60 * 1000);

  await RefreshSessionModel.create({
    userId: user._id,
    tokenHash,
    familyId: familyId ?? crypto.randomUUID(),
    userAgent: req.header("user-agent") ?? "",
    ipAddress: req.ip,
    expiresAt,
  });

  const isProd = env.nodeEnv === "production";
  res.cookie("athletiq_refresh", rawRefresh, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "strict" : "lax",
    path: "/api/v1/auth",
    maxAge: env.jwtRefreshTtlDays * 24 * 60 * 60 * 1000,
  });
  const csrfToken = crypto.randomBytes(24).toString("hex");
  res.cookie("athletiq_csrf", csrfToken, {
    httpOnly: false,
    secure: isProd,
    sameSite: isProd ? "strict" : "lax",
    path: "/",
    maxAge: env.jwtRefreshTtlDays * 24 * 60 * 60 * 1000,
  });

  return { accessToken, refreshToken: rawRefresh, csrfToken };
}

function calculateAge(dob: Date): number {
  const diff = Date.now() - dob.getTime();
  return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
}

router.post(
  "/register",
  authRateLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = registerSchema.parse(req.body);
      const email = body.email.toLowerCase().trim();

      if (body.dateOfBirth) {
        const dob = new Date(body.dateOfBirth);
        if (Number.isNaN(dob.getTime())) {
          throw new AppError(400, ErrorCodes.VALIDATION_ERROR, "Invalid date of birth");
        }
        if (calculateAge(dob) < 18) {
          throw new AppError(
            403,
            ErrorCodes.FORBIDDEN,
            "Account registration is currently restricted to adults (18+) until verified guardian-consent workflows are enabled."
          );
        }
      }

      const existing = await UserModel.findOne({ email }).lean();
      if (existing) {
        throw new AppError(
          409,
          ErrorCodes.CONFLICT,
          "An account with this email address already exists"
        );
      }

      const passwordHash = await bcrypt.hash(body.password, 12);
      const rawVerifyToken = crypto.randomBytes(24).toString("hex");

      const user = await UserModel.create({
        email,
        passwordHash,
        fullName: body.fullName.trim(),
        role: body.role as UserRole,
        status: "active",
        emailVerified: false,
        emailVerificationTokenHash: sha256(rawVerifyToken),
        dateOfBirth: body.dateOfBirth ? new Date(body.dateOfBirth) : null,
        isAdultConfirmed: body.isAdultConfirmed,
      });

      await ConsentRecordModel.create([
        {
          userId: user._id,
          consentType: "terms_privacy",
          granted: true,
          version: "1.0",
          ipAddress: req.ip,
        },
        {
          userId: user._id,
          consentType: "data_processing",
          granted: true,
          version: "1.0",
          ipAddress: req.ip,
        },
      ]);

      if (body.role === "athlete") {
        await AthleteProfileModel.create({
          userId: user._id,
          fullName: user.fullName,
          sports: body.sports ?? [],
          primarySport: body.sports?.[0] ?? "",
          onboardingStep: 1,
          onboardingCompleted: false,
          profileCompletionPct: 20,
        });
      } else if (body.role === "coach" || body.role === "scout") {
        await ProfessionalProfileModel.create({
          userId: user._id,
          role: body.role,
          fullName: user.fullName,
          organizationName: body.organizationName ?? "",
          credentials: body.credentials ?? "",
          specializationSports: body.sports ?? [],
          verificationStatus: "pending_review",
          canVerifyEvidence: false,
        });
      } else if (body.role === "organization") {
        await OrganizationModel.create({
          ownerUserId: user._id,
          name: body.organizationName || `${user.fullName} Sports Org`,
          organizationType: body.organizationType ?? "academy",
          sports: body.sports ?? [],
          verificationStatus: "pending_review",
          canVerifyEvidence: false,
        });
      }

      const tokens = await issueSessionTokens(user, req, res);
      await recordAudit({
        actorId: user._id.toString(),
        actorRole: user.role,
        action: "USER_REGISTERED",
        targetType: "user",
        targetId: user._id.toString(),
        correlationId: req.correlationId,
        ipAddress: req.ip,
      });

      res.status(201).json(
        okResponse({
          user: {
            id: user._id.toString(),
            email: user.email,
            fullName: user.fullName,
            role: user.role,
            emailVerified: user.emailVerified,
          },
          accessToken: tokens.accessToken,
          csrfToken: tokens.csrfToken,
          // Exposed only in non-production for academic/automated email-verification testing
          verificationTokenPreview: env.nodeEnv !== "production" ? rawVerifyToken : undefined,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/login",
  authRateLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = loginSchema.parse(req.body);
      const email = body.email.toLowerCase().trim();
      const user = await UserModel.findOne({ email }).select("+passwordHash");

      if (!user) {
        throw new AppError(401, ErrorCodes.UNAUTHORIZED, "Invalid email or password");
      }
      if (user.status !== "active") {
        throw new AppError(
          403,
          ErrorCodes.FORBIDDEN,
          "Account is suspended or deactivated. Contact an administrator."
        );
      }
      if (user.lockedUntil && user.lockedUntil > new Date()) {
        throw new AppError(
          429,
          ErrorCodes.RATE_LIMITED,
          "Account temporarily locked due to repeated failed attempts. Try again later."
        );
      }

      const valid = await bcrypt.compare(body.password, user.passwordHash);
      if (!valid) {
        user.failedLoginAttempts += 1;
        if (user.failedLoginAttempts >= 5) {
          user.lockedUntil = new Date(Date.now() + 10 * 60 * 1000);
        }
        await user.save();
        throw new AppError(401, ErrorCodes.UNAUTHORIZED, "Invalid email or password");
      }

      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
      user.lastLoginAt = new Date();
      await user.save();

      const tokens = await issueSessionTokens(user, req, res);
      await recordAudit({
        actorId: user._id.toString(),
        actorRole: user.role,
        action: "USER_LOGIN",
        targetType: "user",
        targetId: user._id.toString(),
        correlationId: req.correlationId,
        ipAddress: req.ip,
      });

      res.json(
        okResponse({
          user: {
            id: user._id.toString(),
            email: user.email,
            fullName: user.fullName,
            role: user.role,
            emailVerified: user.emailVerified,
          },
          accessToken: tokens.accessToken,
          refreshToken: env.nodeEnv === "test" ? tokens.refreshToken : undefined,
          csrfToken: tokens.csrfToken,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/refresh",
  verifyCsrfForCookieRoutes,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawRefresh =
        (req.cookies?.athletiq_refresh as string | undefined) ||
        (typeof req.body?.refreshToken === "string" ? req.body.refreshToken : undefined);
      if (!rawRefresh) {
        throw new AppError(401, ErrorCodes.UNAUTHORIZED, "Refresh token missing");
      }

      const tokenHash = sha256(rawRefresh);
      const session = await RefreshSessionModel.findOne({ tokenHash });
      if (!session) {
        throw new AppError(401, ErrorCodes.UNAUTHORIZED, "Invalid refresh session");
      }

      if (session.revokedAt) {
        // Token reuse detected -> revoke entire token family
        await RefreshSessionModel.updateMany(
          { familyId: session.familyId, revokedAt: null },
          { $set: { revokedAt: new Date() } }
        );
        throw new AppError(
          401,
          ErrorCodes.UNAUTHORIZED,
          "Refresh token reuse detected; session family revoked"
        );
      }

      if (session.expiresAt < new Date()) {
        session.revokedAt = new Date();
        await session.save();
        throw new AppError(401, ErrorCodes.UNAUTHORIZED, "Refresh session expired");
      }

      const user = await UserModel.findById(session.userId);
      if (!user || user.status !== "active") {
        throw new AppError(401, ErrorCodes.UNAUTHORIZED, "User account unavailable");
      }

      const tokens = await issueSessionTokens(user, req, res, session.familyId);
      session.revokedAt = new Date();
      session.replacedByTokenHash = sha256(tokens.refreshToken);
      await session.save();

      res.json(
        okResponse({
          accessToken: tokens.accessToken,
          refreshToken: env.nodeEnv === "test" ? tokens.refreshToken : undefined,
          csrfToken: tokens.csrfToken,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/logout",
  verifyCsrfForCookieRoutes,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawRefresh =
        (req.cookies?.athletiq_refresh as string | undefined) ||
        (typeof req.body?.refreshToken === "string" ? req.body.refreshToken : undefined);
      if (rawRefresh) {
        await RefreshSessionModel.updateOne(
          { tokenHash: sha256(rawRefresh) },
          { $set: { revokedAt: new Date() } }
        );
      }
      res.clearCookie("athletiq_refresh", { path: "/api/v1/auth" });
      res.clearCookie("athletiq_csrf", { path: "/" });
      res.json(okResponse({ loggedOut: true }));
    } catch (err) {
      next(err);
    }
  }
);

router.post("/verify-email", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = z.object({ token: z.string().min(6) }).parse(req.body).token;
    const user = await UserModel.findOne({
      emailVerificationTokenHash: sha256(token),
    }).select("+emailVerificationTokenHash");
    if (!user) {
      throw new AppError(400, ErrorCodes.VALIDATION_ERROR, "Invalid or expired verification token");
    }
    user.emailVerified = true;
    user.emailVerificationTokenHash = null;
    await user.save();
    res.json(okResponse({ emailVerified: true }));
  } catch (err) {
    next(err);
  }
});

router.post(
  "/forgot-password",
  authRateLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email } = z.object({ email: z.string().email() }).parse(req.body);
      const user = await UserModel.findOne({ email: email.toLowerCase().trim() });
      let previewToken: string | undefined;
      if (user && user.status === "active") {
        const raw = crypto.randomBytes(24).toString("hex");
        user.passwordResetTokenHash = sha256(raw);
        user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
        await user.save();
        if (env.nodeEnv !== "production") previewToken = raw;
      }
      // Enumeration-resistant response
      res.json(
        okResponse({
          message:
            "If an account exists for that email address, password reset instructions have been generated.",
          resetTokenPreview: previewToken,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

router.post("/reset-password", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = z
      .object({
        token: z.string().min(6),
        newPassword: z
          .string()
          .min(8)
          .max(128)
          .regex(/[A-Z]/, "Password must include an uppercase letter")
          .regex(/[0-9]/, "Password must include a number"),
      })
      .parse(req.body);

    const user = await UserModel.findOne({
      passwordResetTokenHash: sha256(body.token),
      passwordResetExpiresAt: { $gt: new Date() },
    }).select("+passwordResetTokenHash +passwordResetExpiresAt");

    if (!user) {
      throw new AppError(400, ErrorCodes.VALIDATION_ERROR, "Invalid or expired password reset token");
    }

    user.passwordHash = await bcrypt.hash(body.newPassword, 12);
    user.passwordResetTokenHash = null;
    user.passwordResetExpiresAt = null;
    await user.save();
    await RefreshSessionModel.updateMany(
      { userId: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    res.json(okResponse({ passwordReset: true }));
  } catch (err) {
    next(err);
  }
});

router.post(
  "/change-password",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = z
        .object({
          currentPassword: z.string().min(1),
          newPassword: z.string().min(8).max(128),
        })
        .parse(req.body);

      const user = await UserModel.findById(req.user!.userId).select("+passwordHash");
      if (!user) throw new AppError(404, ErrorCodes.NOT_FOUND, "User not found");
      const ok = await bcrypt.compare(body.currentPassword, user.passwordHash);
      if (!ok) throw new AppError(400, ErrorCodes.VALIDATION_ERROR, "Current password is incorrect");

      user.passwordHash = await bcrypt.hash(body.newPassword, 12);
      await user.save();
      await RefreshSessionModel.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
      res.json(okResponse({ changed: true }));
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/delete-account",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await UserModel.findById(req.user!.userId);
      if (!user) throw new AppError(404, ErrorCodes.NOT_FOUND, "User not found");
      user.status = "pending_deletion";
      user.deletionRequestedAt = new Date();
      await user.save();
      await RefreshSessionModel.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
      await recordAudit({
        actorId: user._id.toString(),
        actorRole: user.role,
        action: "ACCOUNT_DELETION_REQUESTED",
        targetType: "user",
        targetId: user._id.toString(),
      });
      res.json(okResponse({ status: "pending_deletion" }));
    } catch (err) {
      next(err);
    }
  }
);

router.get("/me", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await UserModel.findById(req.user!.userId).lean();
    if (!user) throw new AppError(404, ErrorCodes.NOT_FOUND, "User not found");

    let profile: unknown = null;
    if (user.role === "athlete") {
      profile = await AthleteProfileModel.findOne({ userId: user._id }).lean();
    } else if (user.role === "coach" || user.role === "scout") {
      profile = await ProfessionalProfileModel.findOne({ userId: user._id }).lean();
    } else if (user.role === "organization") {
      profile = await OrganizationModel.findOne({ ownerUserId: user._id }).lean();
    }

    const consents = await ConsentRecordModel.find({ userId: user._id }).lean();
    res.json(
      okResponse({
        user: {
          id: user._id.toString(),
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          status: user.status,
          emailVerified: user.emailVerified,
          createdAt: user.createdAt,
        },
        profile,
        consents,
        constants: {
          roles: sharedConstants.roles,
          sports: sharedConstants.sports,
        },
      })
    );
  } catch (err) {
    next(err);
  }
});

router.get("/demo-accounts", (_req: Request, res: Response) => {
  if (!env.enableDemoAccounts || env.nodeEnv === "production") {
    res.json(okResponse({ enabled: false, accounts: [] }));
    return;
  }
  res.json(
    okResponse({
      enabled: true,
      note: "Local synthetic demonstration accounts only (disabled in production).",
      defaultPassword: env.demoSeedPassword,
      accounts: [
        { role: "athlete", email: "arjun.athlete@demo.athletiq.local", label: "Emerging Athletics Sprinter" },
        { role: "coach", email: "meera.coach@demo.athletiq.local", label: "Verified Athletics & Cricket Coach" },
        { role: "scout", email: "vikram.scout@demo.athletiq.local", label: "Verified Multi-Sport Scout" },
        { role: "organization", email: "kalinga.academy@demo.athletiq.local", label: "Verified Sports Academy" },
        { role: "admin", email: "admin@demo.athletiq.local", label: "Platform Administrator" },
      ],
    })
  );
});

export default router;
