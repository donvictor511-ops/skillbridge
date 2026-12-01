import { createHash, randomBytes } from "node:crypto";
import { prisma } from "../../db/prisma";
import { AppError } from "../../utils/appError";
import { authUserSelect } from "./auth.types";
import type { AuthUser } from "./auth.types";

export const SESSION_COOKIE_NAME = "sb_session";
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// We store only the hash of the token, never the token itself.
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface CreatedSession {
  token: string;
  expiresAt: Date;
}

export async function createSession(userId: string): Promise<CreatedSession> {
  // 32 random bytes = a token that cannot be guessed.
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.session.create({
    data: { userId, tokenHash: hashToken(token), expiresAt },
  });

  return { token, expiresAt };
}

// Returns the user for a valid, unexpired session, or null.
export async function findUserBySessionToken(
  token: string,
): Promise<AuthUser | null> {
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      expiresAt: true,
      user: { select: authUserSelect },
    },
  });

  if (!session || session.expiresAt <= new Date()) {
    return null;
  }

  return session.user;
}

export async function deleteSessionByToken(token: string): Promise<void> {
  // deleteMany does not fail if the session is already gone.
  await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

export async function listActiveSessions(userId: string, currentToken: string) {
  const now = new Date();
  const rows = await prisma.session.findMany({
    where: { userId, expiresAt: { gt: now } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
    select: { id: true, tokenHash: true, createdAt: true, expiresAt: true },
  });
  const currentTokenHash = hashToken(currentToken);
  return rows.map(({ tokenHash, ...session }) => ({
    ...session,
    isCurrent: tokenHash === currentTokenHash,
  }));
}

export async function revokeActiveSession(userId: string, sessionId: string, currentToken: string): Promise<void> {
  const result = await prisma.session.deleteMany({
    where: {
      id: sessionId,
      userId,
      expiresAt: { gt: new Date() },
      tokenHash: { not: hashToken(currentToken) },
    },
  });
  if (result.count !== 1) {
    throw new AppError(404, "SESSION_NOT_FOUND", "That active session was not found.");
  }
}

export async function revokeOtherActiveSessions(userId: string, currentToken: string) {
  const result = await prisma.session.deleteMany({
    where: {
      userId,
      expiresAt: { gt: new Date() },
      tokenHash: { not: hashToken(currentToken) },
    },
  });
  return { revokedCount: result.count };
}
