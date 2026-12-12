import type { Request } from "express";
import { OrganizationModel, ProfessionalProfileModel } from "../models/Profiles.js";
import { AppError, ErrorCodes } from "./errors.js";

/**
 * Escapes all RegExp metacharacters so user-provided search strings cannot trigger
 * ReDoS backtracking or unhandled SyntaxError crashes.
 */
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Ensures coach, scout, or organization accounts have admin approval before inspecting
 * protected discovery or athlete endpoints. Admins bypass this check.
 */
export async function assertApprovedProfessionalOrAdmin(req: Request): Promise<void> {
  const viewer = req.user;
  if (!viewer) {
    throw new AppError(401, ErrorCodes.UNAUTHORIZED, "Authentication required");
  }
  if (viewer.role === "admin") return;

  if (viewer.role === "coach" || viewer.role === "scout") {
    const prof = await ProfessionalProfileModel.findOne({ userId: viewer.userId }).lean();
    if (!prof || prof.verificationStatus !== "approved") {
      throw new AppError(
        403,
        ErrorCodes.FORBIDDEN,
        "Your professional account must be approved by an administrator first"
      );
    }
    return;
  }

  if (viewer.role === "organization") {
    const org = await OrganizationModel.findOne({ ownerUserId: viewer.userId }).lean();
    if (!org || org.verificationStatus !== "approved") {
      throw new AppError(
        403,
        ErrorCodes.FORBIDDEN,
        "Your organization must be approved by an administrator first"
      );
    }
    return;
  }

  throw new AppError(403, ErrorCodes.FORBIDDEN, "Professional or administrator role required");
}

/**
 * Enforces visibility settings (public_summary, professionals_only, private) and
 * returns true if the viewer is the owning athlete or an administrator.
 */
export async function assertCanViewAthleteProfile(
  profile: { userId: { toString(): string }; visibility: string },
  req: Request
): Promise<boolean> {
  const viewer = req.user;
  const isOwner = Boolean(viewer && viewer.userId === profile.userId.toString());
  const isAdmin = viewer?.role === "admin";
  if (isOwner || isAdmin) return true;

  if (profile.visibility === "private") {
    throw new AppError(403, ErrorCodes.FORBIDDEN, "This athlete profile is private");
  }

  if (profile.visibility === "professionals_only") {
    if (!viewer || !["coach", "scout", "organization"].includes(viewer.role)) {
      throw new AppError(
        403,
        ErrorCodes.FORBIDDEN,
        "Only authorized sports professionals may view this profile"
      );
    }
    await assertApprovedProfessionalOrAdmin(req);
  }

  return false;
}

/**
 * Strips athlete-selected hiddenFields before sending profile objects to non-owners.
 */
export function redactAthleteFields<T extends Record<string, unknown>>(
  profile: T,
  isOwnerOrAdmin: boolean
): T {
  if (isOwnerOrAdmin) return profile;
  const copy: Record<string, unknown> = { ...profile };
  const hidden = new Set((profile.hiddenFields as string[] | undefined) ?? []);
  delete copy.hiddenFields;
  if (hidden.has("institution")) copy.institution = undefined;
  if (hidden.has("physicalMetrics")) copy.physicalMetrics = undefined;
  if (hidden.has("district")) copy.district = undefined;
  if (hidden.has("city")) copy.city = undefined;
  if (hidden.has("bio")) copy.bio = undefined;
  return copy as T;
}
