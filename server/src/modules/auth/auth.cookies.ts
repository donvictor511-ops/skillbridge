  import type { CookieOptions, Request, Response } from "express";
import { env } from "../../config/env";
import { SESSION_COOKIE_NAME } from "./session.service";

const TWO_FACTOR_LOGIN_CHALLENGE_COOKIE = "sb_two_factor_login";
const TWO_FACTOR_CHALLENGE_TTL_MS = 5 * 60 * 1000;

const baseCookieOptions: CookieOptions = {
  httpOnly: true, // JavaScript in the page cannot read this cookie
  // Production API requests may be cross-site and require credentialed HTTPS.
  sameSite: env.nodeEnv === "production" ? "none" : "lax",
  secure: env.nodeEnv === "production", // HTTPS only in production
  path: "/",
};

export function setSessionCookie(
  res: Response,
  token: string,
  expiresAt: Date,
): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    ...baseCookieOptions,
    expires: expiresAt,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, baseCookieOptions);
}

const twoFactorChallengeCookieBaseOptions: CookieOptions = {
  ...baseCookieOptions,
  path: "/api/v1/auth/two-factor/login/verify",
};

const twoFactorChallengeCookieOptions: CookieOptions = {
  ...twoFactorChallengeCookieBaseOptions,
  maxAge: TWO_FACTOR_CHALLENGE_TTL_MS,
};

export function setTwoFactorLoginChallengeCookie(res: Response, token: string): void {
  res.cookie(TWO_FACTOR_LOGIN_CHALLENGE_COOKIE, token, twoFactorChallengeCookieOptions);
}

export function clearTwoFactorLoginChallengeCookie(res: Response): void {
  res.clearCookie(TWO_FACTOR_LOGIN_CHALLENGE_COOKIE, twoFactorChallengeCookieBaseOptions);
}

export function readTwoFactorLoginChallengeCookie(req: Request): string | null {
  const value: unknown = req.cookies?.[TWO_FACTOR_LOGIN_CHALLENGE_COOKIE];
  return typeof value === "string" && value !== "" ? value : null;
}

// Returns the session token from the request cookies, or null.
export function readSessionToken(req: Request): string | null {
  const value: unknown = req.cookies?.[SESSION_COOKIE_NAME];
  return typeof value === "string" && value !== "" ? value : null;
}
