import { sharedConstants } from "../config/schemas.js";

export const ErrorCodes = sharedConstants.errorCodes as Record<string, string>;

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function okResponse<T>(data: T, meta?: Record<string, unknown>) {
  return meta ? { success: true, data, meta } : { success: true, data };
}
