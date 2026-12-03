import { createHash, randomBytes } from "node:crypto";
import { prisma } from "../../db/prisma";
import { env } from "../../config/env";
import { AppError } from "../../utils/appError";
import { hashPassword } from "./password.service";
import { isPasswordResetEmailConfigured, sendPasswordResetEmail } from "./passwordReset.email";
import { isTwilioConfigured, sendTwilioSmsOtp, verifyTwilioSmsOtp } from "./twilio.service";

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
const RESET_SMS_TTL_MS = 10 * 60 * 1000;
const RESET_RESEND_COOLDOWN_MS = 45 * 1000;
const MAX_RESET_SMS_ATTEMPTS = 5;

function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function requestPasswordReset(
  email: string,
): Promise<{ delivery: "email" | "sms"; message: string }> {
  const emailConfigured = isPasswordResetEmailConfigured();
  const twilioConfigured = isTwilioConfigured();

  if (!emailConfigured && !twilioConfigured) {
    throw new AppError(
      503,
      "PASSWORD_RESET_UNAVAILABLE",
      "Password reset delivery is not set up yet. Configure Twilio SMS or transactional email on the server.",
    );
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, phoneNumber: true, phoneVerifiedAt: true },
  });

  if (twilioConfigured) {
    if (user && user.phoneNumber && user.phoneVerifiedAt) {
      const now = new Date();
      const recentToken = await prisma.passwordResetToken.findFirst({
        where: {
          userId: user.id,
          createdAt: { gt: new Date(now.getTime() - RESET_RESEND_COOLDOWN_MS) },
        },
        select: { id: true },
      });
      if (!recentToken) {
        const tokenHash = hashResetToken(randomBytes(32).toString("base64url"));
        const expiresAt = new Date(now.getTime() + RESET_SMS_TTL_MS);
        const sent = await sendTwilioSmsOtp(
          user.phoneNumber,
          `password-reset:${user.id}`,
          (code) => `Your SkillBridge password reset code is ${code}. It expires in 10 minutes.`,
        );

        await prisma.$transaction(async (tx) => {
          await tx.passwordResetToken.deleteMany({ where: { userId: user.id } });
          await tx.passwordResetToken.create({
            data: {
              userId: user.id,
              channel: "sms",
              tokenHash,
              codeHash: sent.codeHash,
              attempts: 0,
              expiresAt,
            },
          });
        });
      }
    }

    return {
      delivery: "sms",
      message: "If that account has a verified phone number, we sent a 6-digit reset code via Twilio SMS.",
    };
  }

  if (emailConfigured && user) {
    const now = new Date();
    const recentToken = await prisma.passwordResetToken.findFirst({
      where: {
        userId: user.id,
        createdAt: { gt: new Date(now.getTime() - RESET_RESEND_COOLDOWN_MS) },
      },
      select: { id: true },
    });
    if (!recentToken) {
      const token = randomBytes(32).toString("base64url");
      const tokenHash = hashResetToken(token);
      const expiresAt = new Date(now.getTime() + RESET_TOKEN_TTL_MS);

      await prisma.$transaction(async (tx) => {
        await tx.passwordResetToken.deleteMany({ where: { userId: user.id } });
        await tx.passwordResetToken.create({
          data: { userId: user.id, channel: "email", tokenHash, expiresAt },
        });
      });

      const resetUrl = new URL("/reset-password", env.clientOrigin);
      resetUrl.searchParams.set("token", token);

      try {
        await sendPasswordResetEmail(user.email, resetUrl.toString());
      } catch {
        console.error("Password reset email delivery failed.");
        await prisma.passwordResetToken.deleteMany({ where: { tokenHash } });
      }
    }
  }

  return {
    delivery: "email",
    message: "If an account exists for that email, reset instructions are on the way.",
  };
}

export async function resetPassword(input: {
  token?: string;
  email?: string;
  code?: string;
  password: string;
}): Promise<void> {
  const now = new Date();

  if (input.token) {
    const tokenHash = hashResetToken(input.token);
    const reset = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true, channel: true },
    });

    if (!reset || reset.channel !== "email" || reset.expiresAt <= now) {
      throw invalidResetLink();
    }

    await applyNewPassword(reset.id, reset.userId, input.password, now, invalidResetLink);
    return;
  }

  if (!input.email || !input.code) {
    throw invalidResetCode();
  }

  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true, phoneNumber: true, phoneVerifiedAt: true },
  });
  if (!user || !user.phoneNumber || !user.phoneVerifiedAt) {
    throw invalidResetCode();
  }

  const reset = await prisma.passwordResetToken.findFirst({
    where: { userId: user.id, channel: "sms", expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
    select: { id: true, userId: true, codeHash: true, attempts: true, expiresAt: true },
  });
  if (!reset || reset.expiresAt <= now) {
    throw invalidResetCode();
  }
  if (reset.attempts >= MAX_RESET_SMS_ATTEMPTS) {
    throw new AppError(429, "PASSWORD_RESET_LOCKED", "Too many incorrect codes. Request a new reset code.");
  }

  const verified = await verifyTwilioSmsOtp(
    user.phoneNumber,
    input.code,
    `password-reset:${user.id}`,
    reset.codeHash,
  );
  if (!verified) {
    await prisma.passwordResetToken.updateMany({
      where: { id: reset.id, attempts: { lt: MAX_RESET_SMS_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    throw invalidResetCode();
  }

  await applyNewPassword(reset.id, reset.userId, input.password, now, invalidResetCode);
}

async function applyNewPassword(
  resetId: string,
  userId: string,
  password: string,
  now: Date,
  onExpired: () => AppError,
): Promise<void> {
  const passwordHash = await hashPassword(password);
  const consumed = await prisma.$transaction(async (tx) => {
    const claimed = await tx.passwordResetToken.deleteMany({
      where: { id: resetId, expiresAt: { gt: now } },
    });
    if (claimed.count !== 1) return false;

    await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    await tx.session.deleteMany({ where: { userId } });
    await tx.passwordResetToken.deleteMany({ where: { userId } });
    return true;
  });

  if (!consumed) throw onExpired();
}

function invalidResetLink(): AppError {
  return new AppError(
    400,
    "PASSWORD_RESET_LINK_INVALID",
    "This password reset link is invalid or has expired. Request a new one.",
  );
}

function invalidResetCode(): AppError {
  return new AppError(
    400,
    "PASSWORD_RESET_CODE_INVALID",
    "This SMS reset code is invalid or has expired. Request a new one.",
  );
}
