import { createHash, randomBytes } from "node:crypto";
import { prisma } from "../../db/prisma";
import { env } from "../../config/env";
import { AppError } from "../../utils/appError";
import {
  isTransactionalEmailConfigured,
  sendEmailChangeNotificationEmail,
  sendEmailChangeVerificationEmail,
} from "./passwordReset.email";
import {
  isTwilioConfigured,
  maskPhoneNumber,
  sendTwilioSmsOtp,
  verifyTwilioSmsOtp,
} from "./twilio.service";

const EMAIL_CHANGE_TOKEN_TTL_MS = 30 * 60 * 1000;
const EMAIL_CHANGE_SMS_TTL_MS = 10 * 60 * 1000;
const EMAIL_CHANGE_RESEND_COOLDOWN_MS = 45 * 1000;
const MAX_EMAIL_CHANGE_SMS_ATTEMPTS = 5;

function hashEmailChangeToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error &&
    (error.code === "P2002" || error.code === "23505");
}

export async function requestEmailChange(
  userId: string,
  newEmail: string,
): Promise<{ delivery: "email" | "sms"; maskedPhone?: string; message: string }> {
  const emailConfigured = isTransactionalEmailConfigured();
  const twilioConfigured = isTwilioConfigured();

  if (!emailConfigured && !twilioConfigured) {
    throw new AppError(
      503,
      "EMAIL_CHANGE_UNAVAILABLE",
      "Email verification is not configured yet. Configure Twilio SMS or transactional email on the server.",
    );
  }

  const account = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, phoneNumber: true, phoneVerifiedAt: true },
  });
  if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
  if (account.email.toLowerCase() === newEmail) {
    throw new AppError(400, "EMAIL_UNCHANGED", "That is already your current email address.");
  }

  const currentOwner = await prisma.user.findUnique({ where: { email: newEmail }, select: { id: true } });
  if (currentOwner?.id === userId) {
    throw new AppError(400, "EMAIL_UNCHANGED", "That is already your current email address.");
  }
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
    throw new AppError(429, "EMAIL_CHANGE_COOLDOWN", "Please wait a moment before requesting another verification code or link.");
  }

  if (twilioConfigured) {
    if (!account.phoneNumber || !account.phoneVerifiedAt) {
      throw new AppError(
        400,
        "PHONE_VERIFICATION_REQUIRED",
        "Verify your phone number below first so we can confirm email changes via Twilio SMS.",
      );
    }

    const sent = await sendTwilioSmsOtp(
      account.phoneNumber,
      `email-change:${userId}`,
      (code) => `Your SkillBridge code to change your email to ${newEmail} is ${code}. It expires in 10 minutes.`,
    );

    const tokenHash = hashEmailChangeToken(randomBytes(32).toString("base64url"));
    const expiresAt = new Date(now.getTime() + EMAIL_CHANGE_SMS_TTL_MS);
    await prisma.$transaction(async (tx) => {
      await tx.emailChangeToken.deleteMany({ where: { userId } });
      await tx.emailChangeToken.create({
        data: {
          userId,
          newEmail,
          channel: "sms",
          tokenHash,
          codeHash: sent.codeHash,
          attempts: 0,
          expiresAt,
        },
      });
    });

    const maskedPhone = maskPhoneNumber(account.phoneNumber);
    return {
      delivery: "sms",
      maskedPhone,
      message: `Enter the 6-digit SMS code sent to ${maskedPhone} to update your email to ${newEmail}.`,
    };
  }

  if (emailConfigured) {
    const token = randomBytes(32).toString("base64url");
    const tokenHash = hashEmailChangeToken(token);
    const expiresAt = new Date(now.getTime() + EMAIL_CHANGE_TOKEN_TTL_MS);

    try {
      await prisma.$transaction(async (tx) => {
        await tx.emailChangeToken.deleteMany({ where: { userId } });
        await tx.emailChangeToken.create({
          data: { userId, newEmail, channel: "email", tokenHash, expiresAt },
        });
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

    return {
      delivery: "email",
      message: `A verification link was sent to ${newEmail}. Your current email stays active until you confirm the change.`,
    };
  }

  throw new AppError(
    503,
    "EMAIL_CHANGE_UNAVAILABLE",
    "Email verification is not configured yet. Configure Twilio SMS on the server.",
  );
}

export async function confirmEmailChange(
  userId: string,
  input: { token?: string; code?: string },
): Promise<void> {
  const now = new Date();
  const accountBeforeChange = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, phoneNumber: true, phoneVerifiedAt: true },
  });
  if (!accountBeforeChange) throw invalidEmailChangeLink();

  let pending: { id: string; userId: string; newEmail: string; expiresAt: Date } | null = null;

  if (input.token) {
    const tokenHash = hashEmailChangeToken(input.token);
    const found = await prisma.emailChangeToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, newEmail: true, channel: true, expiresAt: true },
    });
    if (!found || found.channel !== "email" || found.userId !== userId || found.expiresAt <= now) {
      throw invalidEmailChangeLink();
    }
    pending = found;
  } else if (input.code) {
    if (!accountBeforeChange.phoneNumber || !accountBeforeChange.phoneVerifiedAt) {
      throw invalidEmailChangeCode();
    }
    const found = await prisma.emailChangeToken.findUnique({
      where: { userId },
      select: { id: true, userId: true, newEmail: true, channel: true, codeHash: true, attempts: true, expiresAt: true },
    });
    if (!found || found.channel !== "sms" || found.expiresAt <= now) {
      throw invalidEmailChangeCode();
    }
    if (found.attempts >= MAX_EMAIL_CHANGE_SMS_ATTEMPTS) {
      throw new AppError(429, "EMAIL_CHANGE_LOCKED", "Too many incorrect codes. Request a new SMS code.");
    }

    const verified = await verifyTwilioSmsOtp(
      accountBeforeChange.phoneNumber,
      input.code,
      `email-change:${userId}`,
      found.codeHash,
    );
    if (!verified) {
      await prisma.emailChangeToken.updateMany({
        where: { id: found.id, attempts: { lt: MAX_EMAIL_CHANGE_SMS_ATTEMPTS } },
        data: { attempts: { increment: 1 } },
      });
      throw invalidEmailChangeCode();
    }
    pending = found;
  } else {
    throw invalidEmailChangeLink();
  }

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

    if (!changed) throw input.token ? invalidEmailChangeLink() : invalidEmailChangeCode();
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (isUniqueConstraintError(error)) throw emailAlreadyInUse();
    throw error;
  }

  if (isTransactionalEmailConfigured()) {
    try {
      await sendEmailChangeNotificationEmail(accountBeforeChange.email);
    } catch {
      console.error("Email change security notice delivery failed.");
    }
  }
}

function emailAlreadyInUse(): AppError {
  return new AppError(409, "EMAIL_ALREADY_IN_USE", "That email address is already connected to a SkillBridge account.");
}

function invalidEmailChangeLink(): AppError {
  return new AppError(400, "EMAIL_CHANGE_LINK_INVALID", "This email verification link is invalid or has expired. Request a new one.");
}

function invalidEmailChangeCode(): AppError {
  return new AppError(400, "EMAIL_CHANGE_CODE_INVALID", "This SMS confirmation code is invalid or has expired. Request a new one.");
}
