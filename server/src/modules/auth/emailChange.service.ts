import { createHash, randomBytes } from "node:crypto";
import { prisma } from "../../db/prisma";
import { env } from "../../config/env";
import { AppError } from "../../utils/appError";
import {
  isTransactionalEmailConfigured,
  sendEmailChangeNotificationEmail,
  sendEmailChangeVerificationEmail,
} from "./passwordReset.email";

const EMAIL_CHANGE_TOKEN_TTL_MS = 30 * 60 * 1000;
const EMAIL_CHANGE_RESEND_COOLDOWN_MS = 60 * 1000;

function hashEmailChangeToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error &&
    (error.code === "P2002" || error.code === "23505");
}

export async function requestEmailChange(userId: string, newEmail: string): Promise<void> {
  if (!isTransactionalEmailConfigured()) {
    throw new AppError(503, "EMAIL_CHANGE_UNAVAILABLE", "Email verification is not configured yet. Please contact SkillBridge support.");
  }

  const account = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true } });
  if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
  if (account.email.toLowerCase() === newEmail) throw new AppError(400, "EMAIL_UNCHANGED", "That is already your current email address.");

  const currentOwner = await prisma.user.findUnique({ where: { email: newEmail }, select: { id: true } });
  if (currentOwner?.id === userId) throw new AppError(400, "EMAIL_UNCHANGED", "That is already your current email address.");
  if (currentOwner) throw emailAlreadyInUse();

  const now = new Date();
  const pendingElsewhere = await prisma.emailChangeToken.findFirst({
    where: { newEmail, userId: { not: userId }, expiresAt: { gt: now } },
    select: { id: true },
  });
  if (pendingElsewhere) throw emailAlreadyInUse();

  const recentRequest = await prisma.emailChangeToken.findFirst({
    where: { userId, createdAt: { gt: new Date(now.getTime() - EMAIL_CHANGE_RESEND_COOLDOWN_MS) } },
    select: { id: true },
  });
  if (recentRequest) {
    throw new AppError(429, "EMAIL_CHANGE_COOLDOWN", "Please wait a minute before requesting another verification email.");
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashEmailChangeToken(token);
  const expiresAt = new Date(now.getTime() + EMAIL_CHANGE_TOKEN_TTL_MS);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.emailChangeToken.deleteMany({ where: { userId } });
      await tx.emailChangeToken.create({ data: { userId, newEmail, tokenHash, expiresAt } });
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(429, "EMAIL_CHANGE_COOLDOWN", "Please wait a minute before requesting another verification email.");
    }
    throw error;
  }

  const confirmationUrl = new URL("/dashboard/settings", env.clientOrigin);
  confirmationUrl.searchParams.set("tab", "account");
  confirmationUrl.searchParams.set("emailToken", token);

  try {
    await sendEmailChangeVerificationEmail(newEmail, confirmationUrl.toString());
  } catch {
    console.error("Email change verification delivery failed.");
    await prisma.emailChangeToken.deleteMany({ where: { tokenHash } });
    throw new AppError(503, "EMAIL_CHANGE_DELIVERY_FAILED", "We could not send the verification email. Please try again later.");
  }
}

export async function confirmEmailChange(userId: string, token: string): Promise<void> {
  const tokenHash = hashEmailChangeToken(token);
  const now = new Date();
  const accountBeforeChange = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!accountBeforeChange) throw invalidEmailChangeLink();
  const pending = await prisma.emailChangeToken.findUnique({
    where: { tokenHash },
    select: { id: true, userId: true, newEmail: true, expiresAt: true },
  });
  if (!pending || pending.userId !== userId || pending.expiresAt <= now) throw invalidEmailChangeLink();

  try {
    const changed = await prisma.$transaction(async (tx) => {
      const claimed = await tx.emailChangeToken.deleteMany({
        where: { id: pending.id, userId, expiresAt: { gt: now } },
      });
      if (claimed.count !== 1) return null;

      const owner = await tx.user.findUnique({ where: { email: pending.newEmail }, select: { id: true } });
      if (owner && owner.id !== userId) throw emailAlreadyInUse();

      const account = await tx.user.update({
        where: { id: userId },
        data: { email: pending.newEmail },
        select: { email: true },
      });
      await tx.emailChangeToken.deleteMany({ where: { userId } });
      return account.email;
    });

    if (!changed) throw invalidEmailChangeLink();
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (isUniqueConstraintError(error)) throw emailAlreadyInUse();
    throw error;
  }

  // The old address receives a security notice, but delivery failure does not
  // undo a successfully confirmed address change.
  try {
    await sendEmailChangeNotificationEmail(accountBeforeChange.email);
  } catch {
    console.error("Email change security notice delivery failed.");
  }
}

function emailAlreadyInUse(): AppError {
  return new AppError(409, "EMAIL_ALREADY_IN_USE", "That email address is already connected to a SkillBridge account.");
}

function invalidEmailChangeLink(): AppError {
  return new AppError(400, "EMAIL_CHANGE_LINK_INVALID", "This email verification link is invalid or has expired. Request a new one.");
}
