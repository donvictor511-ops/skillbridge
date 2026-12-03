import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth";
import { createAuthRateLimit } from "../../middleware/rateLimit";
import { deleteActiveSession } from "./session.controller";
import {
  accountAppeal,
  accountSessions,
  changePasswordHandler,
  confirmEmailChangeHandler,
  confirmPhoneVerificationHandler,
  connectedAccounts,
  dataExport,
  disableTwoFactorHandler,
  enableTwoFactorHandler,
  endAllSessions,
  endOtherSessions,
  finishOAuth,
  getTwoFactorLoginChallengeHandler,
  login,
  logout,
  me,
  oauthProviders,
  register,
  removeVerifiedPhoneHandler,
  requestDisableTwoFactorSmsHandler,
  requestEmailChangeHandler,
  requestPasswordResetHandler,
  requestPhoneVerificationHandler,
  resendTwoFactorLoginSmsHandler,
  resetPasswordHandler,
  startOAuth,
  startTwoFactorSetupHandler,
  twoFactorStatus,
  verifyTwoFactorLoginHandler,
} from "./auth.controller";

export const authRouter = Router();

const registerRateLimit = createAuthRateLimit("register", "email", 5, 60 * 60_000);
const loginRateLimit = createAuthRateLimit("login", "email", 10, 15 * 60_000);
const resetRequestRateLimit = createAuthRateLimit("password-reset-request", "email", 5, 60 * 60_000);
const resetCompleteRateLimit = createAuthRateLimit("password-reset-complete", "token", 10, 15 * 60_000);
const accountAppealRateLimit = createAuthRateLimit("account-appeal", "email", 3, 60 * 60_000);
const emailChangeRequestRateLimit = createAuthRateLimit("email-change-request", "email", 5, 60 * 60_000);
const emailChangeConfirmRateLimit = createAuthRateLimit("email-change-confirm", "token", 10, 15 * 60_000);
const phoneVerifyRateLimit = createAuthRateLimit("phone-verify", "ip", 10, 60 * 60_000);
const twoFactorLoginIpRateLimit = createAuthRateLimit("two-factor-login-ip", "ip", 30, 15 * 60_000);
const twoFactorLoginTokenRateLimit = createAuthRateLimit("two-factor-login-token", "token", 5, 15 * 60_000);
const twoFactorSetupRateLimit = createAuthRateLimit("two-factor-setup", "ip", 10, 60 * 60_000);
const twoFactorCodeRateLimit = createAuthRateLimit("two-factor-code", "ip", 10, 15 * 60_000);

// Mounted at /api/v1/auth
authRouter.post("/register", registerRateLimit, register); // POST /api/v1/auth/register
authRouter.post("/password-reset/request", resetRequestRateLimit, requestPasswordResetHandler);
authRouter.post("/password-reset/complete", resetCompleteRateLimit, resetPasswordHandler);
authRouter.post("/password/change", requireAuth, changePasswordHandler);
authRouter.post("/email/change/request", requireAuth, emailChangeRequestRateLimit, requestEmailChangeHandler);
authRouter.post("/email/change/confirm", requireAuth, emailChangeConfirmRateLimit, confirmEmailChangeHandler);
authRouter.post("/phone/verify/request", requireAuth, phoneVerifyRateLimit, requestPhoneVerificationHandler);
authRouter.post("/phone/verify/confirm", requireAuth, phoneVerifyRateLimit, confirmPhoneVerificationHandler);
authRouter.delete("/phone", requireAuth, phoneVerifyRateLimit, removeVerifiedPhoneHandler);
authRouter.get("/two-factor/status", requireAuth, twoFactorStatus);
authRouter.post("/two-factor/setup", requireAuth, twoFactorSetupRateLimit, startTwoFactorSetupHandler);
authRouter.post("/two-factor/enable", requireAuth, twoFactorCodeRateLimit, enableTwoFactorHandler);
authRouter.post("/two-factor/disable/request", requireAuth, twoFactorCodeRateLimit, requestDisableTwoFactorSmsHandler);
authRouter.post("/two-factor/disable", requireAuth, twoFactorCodeRateLimit, disableTwoFactorHandler);
authRouter.get("/two-factor/login/challenge", twoFactorLoginIpRateLimit, getTwoFactorLoginChallengeHandler);
authRouter.post("/two-factor/login/resend", twoFactorLoginIpRateLimit, resendTwoFactorLoginSmsHandler);
authRouter.post("/two-factor/login/verify", twoFactorLoginIpRateLimit, twoFactorLoginTokenRateLimit, verifyTwoFactorLoginHandler);
authRouter.get("/sessions", requireAuth, accountSessions);
authRouter.delete("/sessions/others", requireAuth, endOtherSessions);
authRouter.delete("/sessions/:sessionId", requireAuth, deleteActiveSession);
authRouter.delete("/sessions", requireAuth, endAllSessions);
authRouter.get("/connected-accounts", requireAuth, connectedAccounts);
authRouter.get("/data-export", requireAuth, dataExport);
authRouter.get("/oauth/providers", oauthProviders);
authRouter.get("/oauth/:provider", startOAuth);
authRouter.get("/oauth/:provider/callback", finishOAuth);
authRouter.post("/login", loginRateLimit, login); // POST /api/v1/auth/login
authRouter.post("/account-appeals", accountAppealRateLimit, accountAppeal); // POST /api/v1/auth/account-appeals
authRouter.post("/logout", logout); // POST /api/v1/auth/logout
authRouter.get("/me", requireAuth, me); // GET  /api/v1/auth/me (protected)
