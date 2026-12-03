import { prisma } from "../../db/prisma";
import { AppError } from "../../utils/appError";
import { verifyPassword } from "./password.service";
import {
  isTwilioConfigured,
  maskPhoneNumber,
  normalizePhoneNumber,
  sendTwilioSmsOtp,
  verifyTwilioSmsOtp,
} from "./twilio.service";

const PHONE_VERIFY_TTL_MS = 10 * 60 * 1000;
const PHONE_RESEND_COOLDOWN_MS = 45 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "P2002" || error.code === "23505")
  );
}

export async function requestPhoneVerification(
  userId: string,
  rawPhoneNumber: string,
): Promise<{ maskedPhone: string; expiresAt: string }> {
  if (!isTwilioConfigured()) {
    throw new AppError(
      503,
      "TWILIO_NOT_CONFIGURED",
      "Twilio SMS verification is not configured on this server yet.",
    );
  }

  const phoneNumber = normalizePhoneNumber(rawPhoneNumber);
  const existingOwner = await prisma.user.findUnique({
    where: { phoneNumber },
    select: { id: true },
  });
  if (existingOwner && existingOwner.id !== userId) {
    throw new AppError(
      409,
      "PHONE_ALREADY_IN_USE",
      "That phone number is already linked to another SkillBridge account.",
    );
  }

  const now = new Date();
  const existingPending = await prisma.phoneVerification.findUnique({
    where: { userId },
    select: { createdAt: true },
  });
  if (existingPending && existingPending.createdAt.getTime() > now.getTime() - PHONE_RESEND_COOLDOWN_MS) {
    throw new AppError(
      429,
      "PHONE_VERIFY_COOLDOWN",
      "Please wait a moment before requesting another SMS verification code.",
    );
  }

  const { codeHash } = await sendTwilioSmsOtp(
    phoneNumber,
    `phone-verify:${userId}`,
    (code) => `Your SkillBridge phone verification code is ${code}. It expires in 10 minutes.`,
  );

  const expiresAt = new Date(now.getTime() + PHONE_VERIFY_TTL_MS);
  await prisma.phoneVerification.upsert({
    where: { userId },
    create: { userId, phoneNumber, codeHash, attempts: 0, createdAt: now, expiresAt },
    update: { phoneNumber, codeHash, attempts: 0, createdAt: now, expiresAt },
  });

  return { maskedPhone: maskPhoneNumber(phoneNumber), expiresAt: expiresAt.toISOString() };
}

export async function confirmPhoneVerification(
  userId: string,
  code: string,
): Promise<{ phoneNumber: string; maskedPhone: string }> {
  const now = new Date();
  const pending = await prisma.phoneVerification.findUnique({
    where: { userId },
    select: { phoneNumber: true, codeHash: true, attempts: true, expiresAt: true },
  });

  if (!pending || pending.expiresAt <= now) {
    throw new AppError(
      400,
      "PHONE_VERIFY_EXPIRED",
      "Your phone verification code has expired. Request a new code.",
    );
  }
  if (pending.attempts >= MAX_VERIFY_ATTEMPTS) {
    throw new AppError(
      429,
      "PHONE_VERIFY_LOCKED",
      "Too many incorrect attempts. Request a new verification code.",
    );
  }

  const verified = await verifyTwilioSmsOtp(
    pending.phoneNumber,
    code,
    `phone-verify:${userId}`,
    pending.codeHash,
  );
  if (!verified) {
    await prisma.phoneVerification.updateMany({
      where: { userId, attempts: { lt: MAX_VERIFY_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    throw new AppError(400, "PHONE_VERIFY_CODE_INVALID", "The 6-digit SMS code is invalid. Please try again.");
  }

  try {
    await prisma.$transaction(async (tx) => {
      const owner = await tx.user.findUnique({
        where: { phoneNumber: pending.phoneNumber },
        select: { id: true },
      });
      if (owner && owner.id !== userId) {
        throw new AppError(
          409,
          "PHONE_ALREADY_IN_USE",
          "That phone number is already linked to another SkillBridge account.",
        );
      }

      await tx.user.update({
        where: { id: userId },
        data: { phoneNumber: pending.phoneNumber, phoneVerifiedAt: now },
      });
      await tx.phoneVerification.deleteMany({ where: { userId } });
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        409,
        "PHONE_ALREADY_IN_USE",
        "That phone number is already linked to another SkillBridge account.",
      );
    }
    throw error;
  }

  return { phoneNumber: pending.phoneNumber, maskedPhone: maskPhoneNumber(pending.phoneNumber) };
}

export async function removeVerifiedPhone(userId: string, currentPassword: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      passwordHash: true,
      twoFactor: { select: { enabledAt: true, method: true } },
    },
  });
  if (!user) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
  if (user.passwordHash.startsWith("oauth-only$")) {
    throw new AppError(409, "PASSWORD_RESET_REQUIRED", "Set an account password before removing your verified phone number.");
  }
  if (!(await verifyPassword(user.passwordHash, currentPassword))) {
    throw new AppError(400, "CURRENT_PASSWORD_INCORRECT", "Your current password is incorrect.");
  }
  if (user.twoFactor?.enabledAt && user.twoFactor.method === "sms") {
    throw new AppError(
      409,
      "TWO_FACTOR_USES_PHONE",
      "Turn off SMS two-factor authentication before removing your phone number.",
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { phoneNumber: null, phoneVerifiedAt: null },
    });
    await tx.phoneVerification.deleteMany({ where: { userId } });
  });
}
