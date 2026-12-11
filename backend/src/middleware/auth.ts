import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { UserModel, type UserRole } from "../models/User.js";
import { AppError, ErrorCodes } from "../utils/errors.js";

export interface AuthenticatedUser {
  userId: string;
  role: UserRole;
  email: string;
  fullName: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  email: string;
  fullName: string;
  type: "access";
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.jwtAccessSecret) as AccessTokenPayload;
  if (decoded.type !== "access") {
    throw new AppError(401, ErrorCodes.UNAUTHORIZED, "Invalid token type");
  }
  return decoded;
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.header("authorization");
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    if (!token) {
      throw new AppError(401, ErrorCodes.UNAUTHORIZED, "Authentication required");
    }

    const payload = verifyAccessToken(token);
    const user = await UserModel.findById(payload.sub).select("status role email fullName").lean();
    if (!user || user.status !== "active") {
      throw new AppError(401, ErrorCodes.UNAUTHORIZED, "Account is inactive or unavailable");
    }

    req.user = {
      userId: user._id.toString(),
      role: user.role,
      email: user.email,
      fullName: user.fullName,
    };
    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
    } else {
      next(new AppError(401, ErrorCodes.UNAUTHORIZED, "Invalid or expired access token"));
    }
  }
}

export async function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.header("authorization");
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    if (!token) {
      return next();
    }
    const payload = verifyAccessToken(token);
    const user = await UserModel.findById(payload.sub).select("status role email fullName").lean();
    if (user && user.status === "active") {
      req.user = {
        userId: user._id.toString(),
        role: user.role,
        email: user.email,
        fullName: user.fullName,
      };
    }
    next();
  } catch {
    next();
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, ErrorCodes.UNAUTHORIZED, "Authentication required"));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          ErrorCodes.FORBIDDEN,
          `Role '${req.user.role}' is not authorized for this action`
        )
      );
      return;
    }
    next();
  };
}
