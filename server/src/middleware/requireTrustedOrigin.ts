import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { AppError } from "../utils/appError";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function isTrustedBrowserOrigin(
  method: string,
  origin: string | undefined,
  clientOrigin: string,
): boolean {
  if (SAFE_METHODS.has(method.toUpperCase()) || !origin) return true;
  return origin === clientOrigin;
}

/**
 * Browsers attach Origin to cross-site form and fetch mutations. Rejecting a
 * mismatched origin here protects cookie-authenticated writes; CORS alone only
 * controls whether a browser may read the response.
 */
export function requireTrustedOrigin(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!isTrustedBrowserOrigin(req.method, req.get("origin"), env.clientOrigin)) {
    throw new AppError(
      403,
      "UNTRUSTED_ORIGIN",
      "This request origin is not allowed.",
    );
  }
  next();
}
