import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth";
import { createAuthRateLimit } from "../../middleware/rateLimit";
import { deleteActiveSession, deleteOtherActiveSessions, getActiveSessions } from "./session.controller";
import { accountAppeal, finishOAuth, login, logout, me, oauthProviders, register, requestPasswordResetHandler, resetPasswordHandler, startOAuth } from "./auth.controller";

export const authRouter = Router();

const registerRateLimit = createAuthRateLimit("register", "email", 5, 60 * 60_000);
const loginRateLimit = createAuthRateLimit("login", "email", 10, 15 * 60_000);
const resetRequestRateLimit = createAuthRateLimit("password-reset-request", "email", 3, 60 * 60_000);
const resetCompleteRateLimit = createAuthRateLimit("password-reset-complete", "token", 10, 15 * 60_000);
const accountAppealRateLimit = createAuthRateLimit("account-appeal", "email", 3, 60 * 60_000);

// Mounted at /api/v1/auth
authRouter.post("/register", registerRateLimit, register); // POST /api/v1/auth/register
authRouter.post("/password-reset/request", resetRequestRateLimit, requestPasswordResetHandler);
authRouter.post("/password-reset/complete", resetCompleteRateLimit, resetPasswordHandler);
authRouter.get("/oauth/providers", oauthProviders);
authRouter.get("/oauth/:provider", startOAuth);
authRouter.get("/oauth/:provider/callback", finishOAuth);
authRouter.post("/login", loginRateLimit, login); // POST /api/v1/auth/login
authRouter.post("/account-appeals", accountAppealRateLimit, accountAppeal); // POST /api/v1/auth/account-appeals
authRouter.post("/logout", logout); // POST /api/v1/auth/logout
authRouter.get("/sessions", requireAuth, getActiveSessions);
authRouter.delete("/sessions/others", requireAuth, deleteOtherActiveSessions);
authRouter.delete("/sessions/:sessionId", requireAuth, deleteActiveSession);
authRouter.get("/me", requireAuth, me); // GET  /api/v1/auth/me (protected)
