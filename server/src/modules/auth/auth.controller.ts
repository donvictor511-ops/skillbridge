import type { Request, Response } from "express";
import { AppError } from "../../utils/appError";
import {
  clearSessionCookie,
  clearTwoFactorLoginChallengeCookie,
  readTwoFactorLoginChallengeCookie,
  readSessionToken,
  setSessionCookie,
  setTwoFactorLoginChallengeCookie,
} from "./auth.cookies";
import {
  accountAppealSchema,
  currentPasswordOnlySchema,
  emailChangeConfirmationSchema,
  emailChangeRequestSchema,
  loginSchema,
  passwordChangeSchema,
  passwordResetRequestSchema,
  passwordResetSchema,
  phoneVerificationConfirmSchema,
  phoneVerificationRequestSchema,
  registerSchema,
  twoFactorCodeSchema,
  twoFactorDisableSchema,
  twoFactorLoginChallengeOptionalSchema,
  twoFactorLoginSchema,
  twoFactorSetupSchema,
} from "./auth.schema";
import { loginUser, registerUser, submitAccountAppeal } from "./auth.service";
import { createSession, deleteAllSessions, deleteOtherSessions, deleteSessionByToken, listSessions } from "./session.service";
import { requestPasswordReset, resetPassword } from "./passwordReset.service";
import { beginOAuth, completeOAuth, getOAuthAvailability, isOAuthProvider, oauthFailureUrl, oauthSuccessUrl, oauthTwoFactorUrl } from "./oauth.service";
import { changeAccountPassword, exportAccountData, getConnectedAccounts } from "./accountSettings.service";
import { confirmEmailChange, requestEmailChange } from "./emailChange.service";
import { confirmPhoneVerification, removeVerifiedPhone, requestPhoneVerification } from "./phoneVerification.service";
import {
  beginTwoFactorSetup,
  disableTwoFactor,
  enableTwoFactor,
  getTwoFactorLoginChallengeDetails,
  getTwoFactorStatus,
  requestDisableTwoFactorSms,
  resendTwoFactorLoginSms,
  verifyTwoFactorLogin,
} from "./twoFactor.service";

export function oauthProviders(_req: Request, res: Response): void {
  res.status(200).json({ data: getOAuthAvailability() });
}

export function startOAuth(req: Request, res: Response): void {
  const providerParam = req.params.provider;
  const provider = typeof providerParam === "string" ? providerParam : "";
  if (!isOAuthProvider(provider)) {
    res.status(404).json({ error: { code: "OAUTH_PROVIDER_UNKNOWN", message: "That sign-in provider is not supported." } });
    return;
  }
  beginOAuth(req, res, provider);
}

export async function finishOAuth(req: Request, res: Response): Promise<void> {
  clearTwoFactorLoginChallengeCookie(res);
  const providerParam = req.params.provider;
  const provider = typeof providerParam === "string" ? providerParam : "";
  if (!isOAuthProvider(provider)) {
    res.redirect(302, oauthFailureUrl("google"));
    return;
  }
  try {
    const challengeToken = await completeOAuth(req, res, provider);
    if (challengeToken) {
      setTwoFactorLoginChallengeCookie(res, challengeToken);
      res.setHeader("Cache-Control", "no-store");
      res.redirect(302, oauthTwoFactorUrl());
      return;
    }
    res.redirect(302, oauthSuccessUrl());
  } catch {
    // Avoid putting provider error details, access tokens, or account data in
    // the browser URL or server logs.
    res.redirect(302, oauthFailureUrl(provider));
  }
}

export async function register(req: Request, res: Response): Promise<void> {
  // If the body is invalid, parse() throws a ZodError, and the error handler
  // turns it into a 400 response. The controller stays short and simple.
  const input = registerSchema.parse(req.body);

  const user = await registerUser(input);

  // A new account starts logged in, like most websites.
  clearTwoFactorLoginChallengeCookie(res);
  const session = await createSession(user.id);
  setSessionCookie(res, session.token, session.expiresAt);

  res.status(201).json({ data: { user } });
}

export async function login(req: Request, res: Response): Promise<void> {
  const input = loginSchema.parse(req.body);

  const result = await loginUser(input);
  if ("twoFactorRequired" in result) {
    res.setHeader("Cache-Control", "private, no-store");
    res.status(202).json({ data: result });
    return;
  }

  clearTwoFactorLoginChallengeCookie(res);
  setSessionCookie(res, result.session.token, result.session.expiresAt);
  res.status(200).json({ data: { user: result.user } });
}

export async function verifyTwoFactorLoginHandler(req: Request, res: Response): Promise<void> {
  const input = twoFactorLoginSchema.parse(req.body);
  const challengeToken = input.challengeToken ?? readTwoFactorLoginChallengeCookie(req);
  if (!challengeToken) throw new AppError(400, "TWO_FACTOR_CHALLENGE_INVALID", "This sign-in challenge is invalid or expired. Log in again.");
  const result = await verifyTwoFactorLogin(challengeToken, input.code);
  setSessionCookie(res, result.session.token, result.session.expiresAt);
  clearTwoFactorLoginChallengeCookie(res);
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: { user: result.user } });
}

export async function getTwoFactorLoginChallengeHandler(req: Request, res: Response): Promise<void> {
  const challengeToken = readTwoFactorLoginChallengeCookie(req);
  if (!challengeToken) throw new AppError(400, "TWO_FACTOR_CHALLENGE_INVALID", "This sign-in challenge is invalid or expired. Log in again.");
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: await getTwoFactorLoginChallengeDetails(challengeToken) });
}

export async function resendTwoFactorLoginSmsHandler(req: Request, res: Response): Promise<void> {
  const input = twoFactorLoginChallengeOptionalSchema.parse(req.body ?? {});
  const challengeToken = input.challengeToken ?? readTwoFactorLoginChallengeCookie(req);
  if (!challengeToken) throw new AppError(400, "TWO_FACTOR_CHALLENGE_INVALID", "This sign-in challenge is invalid or expired. Log in again.");
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: await resendTwoFactorLoginSms(challengeToken) });
}

export async function accountAppeal(req: Request, res: Response): Promise<void> {
  const input = accountAppealSchema.parse(req.body);
  res.status(201).json({ data: await submitAccountAppeal(input) });
}

export async function requestPasswordResetHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = passwordResetRequestSchema.parse(req.body);
  const result = await requestPasswordReset(input.email);
  res.status(200).json({ data: result });
}

export async function resetPasswordHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = passwordResetSchema.parse(req.body);
  await resetPassword(input);
  res.status(200).json({ data: { message: "Your password has been updated. Please log in." } });
}

export async function logout(req: Request, res: Response): Promise<void> {
  const token = readSessionToken(req);

  if (token) {
    await deleteSessionByToken(token);
  }

  clearSessionCookie(res);
  res.status(204).send();
}

// Protected by requireAuth, which sets req.user.
export function me(req: Request, res: Response): void {
  if (!req.user) {
    throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  }

  res.status(200).json({ data: { user: req.user } });
}

export async function accountSessions(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  const token = readSessionToken(req);
  if (!token) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: { sessions: await listSessions(req.user.id, token) } });
}

export async function endOtherSessions(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  const token = readSessionToken(req);
  if (!token) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  const signedOutCount = await deleteOtherSessions(req.user.id, token);
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: { signedOutCount } });
}

export async function endAllSessions(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  await deleteAllSessions(req.user.id);
  clearSessionCookie(res);
  res.status(204).send();
}

export async function changePasswordHandler(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  const token = readSessionToken(req);
  if (!token) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  const input = passwordChangeSchema.parse(req.body);
  const result = await changeAccountPassword(req.user.id, token, input.currentPassword, input.newPassword);
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: { message: "Password updated.", ...result } });
}

export async function requestEmailChangeHandler(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  const input = emailChangeRequestSchema.parse(req.body);
  const result = await requestEmailChange(req.user.id, input.email);
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: result });
}

export async function confirmEmailChangeHandler(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  const input = emailChangeConfirmationSchema.parse(req.body);
  await confirmEmailChange(req.user.id, input);
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: { message: "Your account email has been updated." } });
}

export async function requestPhoneVerificationHandler(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  const input = phoneVerificationRequestSchema.parse(req.body);
  const result = await requestPhoneVerification(req.user.id, input.phoneNumber);
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: result });
}

export async function confirmPhoneVerificationHandler(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  const input = phoneVerificationConfirmSchema.parse(req.body);
  const result = await confirmPhoneVerification(req.user.id, input.code);
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: result });
}

export async function removeVerifiedPhoneHandler(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  const input = currentPasswordOnlySchema.parse(req.body);
  await removeVerifiedPhone(req.user.id, input.currentPassword);
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: { message: "Phone number removed from your account." } });
}

export async function twoFactorStatus(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: await getTwoFactorStatus(req.user.id) });
}

export async function startTwoFactorSetupHandler(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  const input = twoFactorSetupSchema.parse(req.body);
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: await beginTwoFactorSetup(req.user.id, input.currentPassword, input.method, input.phoneNumber) });
}

export async function enableTwoFactorHandler(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  const input = twoFactorCodeSchema.parse(req.body);
  const recoveryCodes = await enableTwoFactor(req.user.id, input.code);
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: { enabled: true, recoveryCodes } });
}

export async function requestDisableTwoFactorSmsHandler(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  const input = currentPasswordOnlySchema.parse(req.body);
  const result = await requestDisableTwoFactorSms(req.user.id, input.currentPassword);
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: result });
}

export async function disableTwoFactorHandler(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  const input = twoFactorDisableSchema.parse(req.body);
  await disableTwoFactor(req.user.id, input.currentPassword, input.code);
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: { enabled: false } });
}

export async function connectedAccounts(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: { accounts: await getConnectedAccounts(req.user.id) } });
}

export async function dataExport(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  const data = await exportAccountData(req.user.id);
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Disposition", 'attachment; filename="skillbridge-account-data.json"');
  res.status(200).json(data);
}
