import { randomBytes, createHash } from "node:crypto";
import { prisma } from "../../db/prisma";
import { env } from "../../config/env";
import { AppError } from "../../utils/appError";
import { authUserSelect } from "./auth.types";
import type { AuthUser } from "./auth.types";
import { verifyPassword } from "./password.service";
import { createSession } from "./session.service";
import type { CreatedSession } from "./session.service";
import {
  createTotpUri,
  decryptTotpSecret,
  encryptTotpSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCode,
  matchingTotpStep,
  normalizeRecoveryCode,
} from "./twoFactor.crypto";
import {
  isTwilioConfigured,
  maskPhoneNumber,
  normalizePhoneNumber,
  sendTwilioSmsOtp,
  verifyTwilioSmsOtp,
} from "./twilio.service";

const LOGIN_CHALLENGE_TTL_MS = 5 * 60 * 1000;
const SETUP_TTL_MS = 10 * 60 * 1000;
const SMS_RESEND_COOLDOWN_MS = 45 * 1000;
const MAX_SMS_ATTEMPTS = 5;

export type TwoFactorMethod = "authenticator" | "sms";

export interface TwoFactorLoginChallenge {
  twoFactorRequired: true;
  challengeToken: string;
  method: TwoFactorMethod;
  maskedPhone: string | null;
}

export interface CompletedTwoFactorLogin {
  user: AuthUser;
  session: CreatedSession;
}

export async function isTwoFactorEnabled(userId: string): Promise<boolean> {
  const factor = await prisma.userTwoFactor.findUnique({ where: { userId }, select: { enabledAt: true } });
  return Boolean(factor?.enabledAt);
}

export async function createTwoFactorLoginChallenge(userId: string): Promise<{
  challengeToken: string;
  method: TwoFactorMethod;
  maskedPhone: string | null;
}> {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const factor = await prisma.userTwoFactor.findUnique({
    where: { userId },
    select: {
      enabledAt: true,
      method: true,
      phoneNumber: true,
      user: { select: { phoneNumber: true } },
    },
  });
  if (!factor?.enabledAt) throw invalidLoginChallenge();

  const method: TwoFactorMethod = factor.method === "sms" ? "sms" : "authenticator";
  const targetPhone = method === "sms" ? factor.phoneNumber ?? factor.user.phoneNumber : null;

  let smsCodeHash: string | null = null;
  if (method === "sms" && targetPhone && isTwilioConfigured()) {
    try {
      const sent = await sendTwilioSmsOtp(
        targetPhone,
        `two-factor-login:${userId}`,
        (code) => `Your SkillBridge sign-in code is ${code}. It expires in 5 minutes.`,
      );
      smsCodeHash = sent.codeHash;
    } catch {
      // Keep the challenge active so recovery codes still work if Twilio is temporarily unavailable.
    }
  }

  await prisma.twoFactorLoginChallenge.upsert({
    where: { userId },
    create: {
      userId,
      tokenHash: hashOpaqueToken(token),
      smsCodeHash,
      smsCodeAttempts: 0,
      expiresAt: new Date(now.getTime() + LOGIN_CHALLENGE_TTL_MS),
    },
    update: {
      tokenHash: hashOpaqueToken(token),
      smsCodeHash,
      smsCodeAttempts: 0,
      createdAt: now,
      expiresAt: new Date(now.getTime() + LOGIN_CHALLENGE_TTL_MS),
    },
  });

  return {
    challengeToken: token,
    method,
    maskedPhone: targetPhone ? maskPhoneNumber(targetPhone) : null,
  };
}

export async function getTwoFactorLoginChallengeDetails(challengeToken: string): Promise<{
  method: TwoFactorMethod;
  maskedPhone: string | null;
}> {
  const now = new Date();
  const challenge = await prisma.twoFactorLoginChallenge.findUnique({
    where: { tokenHash: hashOpaqueToken(challengeToken) },
    select: {
      expiresAt: true,
      user: {
        select: {
          phoneNumber: true,
          twoFactor: { select: { enabledAt: true, method: true, phoneNumber: true } },
        },
      },
    },
  });
  if (!challenge || challenge.expiresAt <= now || !challenge.user.twoFactor?.enabledAt) {
    throw invalidLoginChallenge();
  }
  const method: TwoFactorMethod = challenge.user.twoFactor.method === "sms" ? "sms" : "authenticator";
  const phone = method === "sms"
    ? challenge.user.twoFactor.phoneNumber ?? challenge.user.phoneNumber
    : null;
  return {
    method,
    maskedPhone: phone ? maskPhoneNumber(phone) : null,
  };
}

export async function resendTwoFactorLoginSms(challengeToken: string): Promise<{ maskedPhone: string }> {
  if (!isTwilioConfigured()) {
    throw new AppError(503, "TWILIO_NOT_CONFIGURED", "Twilio SMS verification is not configured on this server.");
  }
  const now = new Date();
  const challenge = await prisma.twoFactorLoginChallenge.findUnique({
    where: { tokenHash: hashOpaqueToken(challengeToken) },
    select: {
      id: true,
      userId: true,
      createdAt: true,
      expiresAt: true,
      user: {
        select: {
          phoneNumber: true,
          twoFactor: { select: { enabledAt: true, method: true, phoneNumber: true } },
        },
      },
    },
  });
  if (!challenge || challenge.expiresAt <= now || !challenge.user.twoFactor?.enabledAt) {
    throw invalidLoginChallenge();
  }
  if (challenge.user.twoFactor.method !== "sms") {
    throw new AppError(400, "TWO_FACTOR_NOT_SMS", "This account uses an authenticator app rather than SMS.");
  }
  const phone = challenge.user.twoFactor.phoneNumber ?? challenge.user.phoneNumber;
  if (!phone) {
    throw new AppError(400, "TWO_FACTOR_PHONE_MISSING", "No phone number is linked to this two-factor setup.");
  }
  if (challenge.createdAt.getTime() > now.getTime() - SMS_RESEND_COOLDOWN_MS) {
    throw new AppError(429, "TWO_FACTOR_RESEND_COOLDOWN", "Please wait a moment before requesting another SMS code.");
  }

  const sent = await sendTwilioSmsOtp(
    phone,
    `two-factor-login:${challenge.userId}`,
    (code) => `Your SkillBridge sign-in code is ${code}. It expires in 5 minutes.`,
  );

  await prisma.twoFactorLoginChallenge.updateMany({
    where: { id: challenge.id, userId: challenge.userId },
    data: {
      smsCodeHash: sent.codeHash,
      smsCodeAttempts: 0,
      createdAt: now,
      expiresAt: new Date(now.getTime() + LOGIN_CHALLENGE_TTL_MS),
    },
  });

  return { maskedPhone: maskPhoneNumber(phone) };
}

export async function verifyTwoFactorLogin(challengeToken: string, code: string): Promise<CompletedTwoFactorLogin> {
  const now = new Date();
  const challenge = await prisma.twoFactorLoginChallenge.findUnique({
    where: { tokenHash: hashOpaqueToken(challengeToken) },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      smsCodeHash: true,
      smsCodeAttempts: true,
      user: {
        select: {
          ...authUserSelect,
          twoFactor: { select: { enabledAt: true, method: true, phoneNumber: true, secretEncrypted: true, lastAcceptedStep: true } },
        },
      },
    },
  });
  if (!challenge || challenge.expiresAt <= now) throw invalidLoginChallenge();
  if (challenge.user.suspendedAt) throw new AppError(403, "ACCOUNT_SUSPENDED", "This account is suspended. Contact SkillBridge support.");

  const factor = challenge.user.twoFactor;
  if (!factor?.enabledAt || challenge.smsCodeAttempts >= MAX_SMS_ATTEMPTS) throw invalidLoginChallenge();

  const method: TwoFactorMethod = factor.method === "sms" ? "sms" : "authenticator";
  let acceptedStep: bigint | null = null;
  let smsCodeAccepted = false;
  let recoveryHash: string | null = null;

  if (method === "sms") {
    const targetPhone = factor.phoneNumber ?? challenge.user.phoneNumber;
    if (targetPhone && isTwilioConfigured()) {
      smsCodeAccepted = await verifyTwilioSmsOtp(
        targetPhone,
        code,
        `two-factor-login:${challenge.userId}`,
        challenge.smsCodeHash,
      );
    }
  } else if (factor.secretEncrypted) {
    acceptedStep = matchingTotpStep(decryptTotpSecret(factor.secretEncrypted), code, now.getTime(), factor.lastAcceptedStep);
  }

  if (!smsCodeAccepted && acceptedStep === null) {
    recoveryHash = hashRecoveryCode(code);
    const recoveryCode = await prisma.twoFactorRecoveryCode.findFirst({
      where: { userId: challenge.userId, codeHash: recoveryHash, usedAt: null },
      select: { id: true },
    });
    if (!recoveryCode) {
      if (method === "sms") {
        await prisma.twoFactorLoginChallenge.updateMany({
          where: { id: challenge.id, userId: challenge.userId, expiresAt: { gt: now }, smsCodeAttempts: { lt: MAX_SMS_ATTEMPTS } },
          data: { smsCodeAttempts: { increment: 1 } },
        });
        throw invalidSmsCode();
      }
      throw invalidAuthenticatorCode();
    }
  }

  const consumed = await prisma.$transaction(async (tx) => {
    const claimed = await tx.twoFactorLoginChallenge.deleteMany({
      where: { id: challenge.id, userId: challenge.userId, expiresAt: { gt: now }, smsCodeAttempts: { lt: MAX_SMS_ATTEMPTS } },
    });
    if (claimed.count !== 1) return false;

    if (smsCodeAccepted) return true;

    if (acceptedStep !== null) {
      const updated = await tx.userTwoFactor.updateMany({
        where: {
          userId: challenge.userId,
          enabledAt: { not: null },
          OR: [
            { lastAcceptedStep: null },
            { lastAcceptedStep: { lt: acceptedStep } },
          ],
        },
        data: { lastAcceptedStep: acceptedStep },
      });
      return updated.count === 1;
    }

    const used = await tx.twoFactorRecoveryCode.updateMany({
      where: { userId: challenge.userId, codeHash: recoveryHash!, usedAt: null },
      data: { usedAt: now },
    });
    return used.count === 1;
  });
  if (!consumed) throw invalidLoginChallenge();

  const user: AuthUser = {
    id: challenge.user.id,
    email: challenge.user.email,
    phoneNumber: challenge.user.phoneNumber,
    phoneVerifiedAt: challenge.user.phoneVerifiedAt,
    createdAt: challenge.user.createdAt,
    capabilities: challenge.user.capabilities,
    role: challenge.user.role,
    suspendedAt: challenge.user.suspendedAt,
    suspensionReason: challenge.user.suspensionReason,
    restrictedUntil: challenge.user.restrictedUntil,
    restrictionReason: challenge.user.restrictionReason,
    onboardedAt: challenge.user.onboardedAt,
  };
  const session = await createSession(user.id);
  return { user, session };
}

export async function getTwoFactorStatus(userId: string) {
  const [factor, user] = await Promise.all([
    prisma.userTwoFactor.findUnique({
      where: { userId },
      select: { enabledAt: true, method: true, phoneNumber: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { phoneNumber: true, phoneVerifiedAt: true },
    }),
  ]);
  const recoveryCodesRemaining = factor?.enabledAt
    ? await prisma.twoFactorRecoveryCode.count({ where: { userId, usedAt: null } })
    : 0;
  const activePhone = factor?.enabledAt && factor.method === "sms"
    ? factor.phoneNumber ?? user?.phoneNumber ?? null
    : user?.phoneVerifiedAt
      ? user.phoneNumber
      : null;

  return {
    enabled: Boolean(factor?.enabledAt),
    method: factor?.enabledAt ? (factor.method === "sms" ? "sms" : "authenticator") as TwoFactorMethod : null,
    enabledAt: factor?.enabledAt ?? null,
    recoveryCodesRemaining,
    setupAvailable: Boolean(env.twoFactorEncryptionKey),
    smsSetupAvailable: isTwilioConfigured(),
    maskedPhone: activePhone ? maskPhoneNumber(activePhone) : null,
    phoneNumber: user?.phoneVerifiedAt ? user.phoneNumber : null,
  };
}

export async function beginTwoFactorSetup(
  userId: string,
  currentPassword: string,
  method: TwoFactorMethod = "authenticator",
  rawPhoneNumber?: string,
) {
  const account = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, passwordHash: true, phoneNumber: true, phoneVerifiedAt: true },
  });
  if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
  await verifyCurrentPassword(account.passwordHash, currentPassword);

  const current = await prisma.userTwoFactor.findUnique({ where: { userId }, select: { enabledAt: true } });
  if (current?.enabledAt) throw new AppError(409, "TWO_FACTOR_ALREADY_ENABLED", "Two-factor authentication is already enabled.");

  if (method === "sms") {
    if (!isTwilioConfigured()) {
      throw new AppError(503, "TWILIO_NOT_CONFIGURED", "Twilio SMS verification is not configured on this server yet.");
    }
    const candidatePhone = rawPhoneNumber?.trim()
      ? normalizePhoneNumber(rawPhoneNumber)
      : account.phoneNumber;
    if (!candidatePhone) {
      throw new AppError(400, "PHONE_NUMBER_REQUIRED", "Enter your phone number in international format (for example, +2347071520394).");
    }

    const existingOwner = await prisma.user.findUnique({
      where: { phoneNumber: candidatePhone },
      select: { id: true },
    });
    if (existingOwner && existingOwner.id !== userId) {
      throw new AppError(409, "PHONE_ALREADY_IN_USE", "That phone number is already linked to another SkillBridge account.");
    }

    const { codeHash } = await sendTwilioSmsOtp(
      candidatePhone,
      `two-factor-setup:${userId}`,
      (code) => `Your SkillBridge two-factor setup code is ${code}. It expires in 10 minutes.`,
    );
    const expiresAt = new Date(Date.now() + SETUP_TTL_MS);

    await prisma.userTwoFactor.upsert({
      where: { userId },
      create: {
        userId,
        method: "sms",
        pendingPhoneNumber: candidatePhone,
        pendingSmsCodeHash: codeHash,
        pendingSmsExpiresAt: expiresAt,
        pendingSmsAttempts: 0,
      },
      update: {
        method: "sms",
        phoneNumber: null,
        secretEncrypted: null,
        pendingSecretEncrypted: null,
        pendingExpiresAt: null,
        pendingPhoneNumber: candidatePhone,
        pendingSmsCodeHash: codeHash,
        pendingSmsExpiresAt: expiresAt,
        pendingSmsAttempts: 0,
        enabledAt: null,
        lastAcceptedStep: null,
      },
    });

    return {
      method: "sms" as const,
      maskedPhone: maskPhoneNumber(candidatePhone),
      expiresAt: expiresAt.toISOString(),
    };
  }

  if (!env.twoFactorEncryptionKey) {
    throw new AppError(503, "TWO_FACTOR_SETUP_UNAVAILABLE", "Authenticator app setup is not configured on this server yet.");
  }

  const secret = generateTotpSecret();
  const pendingSecretEncrypted = encryptTotpSecret(secret);
  const expiresAt = new Date(Date.now() + SETUP_TTL_MS);
  await prisma.userTwoFactor.upsert({
    where: { userId },
    create: { userId, method: "authenticator", pendingSecretEncrypted, pendingExpiresAt: expiresAt },
    update: {
      method: "authenticator",
      phoneNumber: null,
      pendingSecretEncrypted,
      pendingExpiresAt: expiresAt,
      pendingPhoneNumber: null,
      pendingSmsCodeHash: null,
      pendingSmsExpiresAt: null,
      pendingSmsAttempts: 0,
      secretEncrypted: null,
      enabledAt: null,
      lastAcceptedStep: null,
    },
  });

  return {
    method: "authenticator" as const,
    secret,
    otpauthUrl: createTotpUri(secret, account.email),
    expiresAt: expiresAt.toISOString(),
  };
}

export async function enableTwoFactor(userId: string, code: string): Promise<string[]> {
  const now = new Date();
  const factor = await prisma.userTwoFactor.findUnique({
    where: { userId },
    select: {
      enabledAt: true,
      method: true,
      pendingSecretEncrypted: true,
      pendingExpiresAt: true,
      pendingPhoneNumber: true,
      pendingSmsCodeHash: true,
      pendingSmsExpiresAt: true,
      pendingSmsAttempts: true,
    },
  });
  if (factor?.enabledAt) throw new AppError(409, "TWO_FACTOR_ALREADY_ENABLED", "Two-factor authentication is already enabled.");

  if (factor?.method === "sms") {
    if (!factor.pendingPhoneNumber || !factor.pendingSmsExpiresAt || factor.pendingSmsExpiresAt <= now) {
      throw new AppError(400, "TWO_FACTOR_SETUP_EXPIRED", "SMS two-factor setup expired. Start setup again.");
    }
    if (factor.pendingSmsAttempts >= MAX_SMS_ATTEMPTS) {
      throw new AppError(429, "TWO_FACTOR_SETUP_LOCKED", "Too many incorrect attempts. Start setup again.");
    }

    const verified = await verifyTwilioSmsOtp(
      factor.pendingPhoneNumber,
      code,
      `two-factor-setup:${userId}`,
      factor.pendingSmsCodeHash,
    );
    if (!verified) {
      await prisma.userTwoFactor.updateMany({
        where: { userId, pendingSmsAttempts: { lt: MAX_SMS_ATTEMPTS } },
        data: { pendingSmsAttempts: { increment: 1 } },
      });
      throw invalidSmsCode();
    }

    const recoveryCodes = generateRecoveryCodes();
    const updated = await prisma.$transaction(async (tx) => {
      const activated = await tx.userTwoFactor.updateMany({
        where: {
          userId,
          enabledAt: null,
          method: "sms",
          pendingPhoneNumber: factor.pendingPhoneNumber,
          pendingSmsExpiresAt: { gt: now },
        },
        data: {
          phoneNumber: factor.pendingPhoneNumber,
          pendingPhoneNumber: null,
          pendingSmsCodeHash: null,
          pendingSmsExpiresAt: null,
          pendingSmsAttempts: 0,
          enabledAt: now,
        },
      });
      if (activated.count !== 1) return false;

      const phoneOwner = await tx.user.findUnique({
        where: { phoneNumber: factor.pendingPhoneNumber! },
        select: { id: true },
      });
      if (!phoneOwner || phoneOwner.id === userId) {
        await tx.user.update({
          where: { id: userId },
          data: { phoneNumber: factor.pendingPhoneNumber, phoneVerifiedAt: now },
        });
      }

      await tx.twoFactorRecoveryCode.deleteMany({ where: { userId } });
      await tx.twoFactorRecoveryCode.createMany({
        data: recoveryCodes.map((recoveryCode) => ({ userId, codeHash: hashRecoveryCode(recoveryCode) })),
      });
      return true;
    });
    if (!updated) throw new AppError(400, "TWO_FACTOR_SETUP_EXPIRED", "SMS two-factor setup expired. Start setup again.");
    return recoveryCodes;
  }

  if (!factor?.pendingSecretEncrypted || !factor.pendingExpiresAt || factor.pendingExpiresAt <= now) {
    throw new AppError(400, "TWO_FACTOR_SETUP_EXPIRED", "Two-factor setup expired. Start setup again.");
  }

  const secret = decryptTotpSecret(factor.pendingSecretEncrypted);
  const acceptedStep = matchingTotpStep(secret, code, now.getTime());
  if (acceptedStep === null) throw invalidAuthenticatorCode();

  const recoveryCodes = generateRecoveryCodes();
  const updated = await prisma.$transaction(async (tx) => {
    const activated = await tx.userTwoFactor.updateMany({
      where: { userId, enabledAt: null, pendingSecretEncrypted: factor.pendingSecretEncrypted, pendingExpiresAt: { gt: now } },
      data: {
        secretEncrypted: factor.pendingSecretEncrypted,
        pendingSecretEncrypted: null,
        pendingExpiresAt: null,
        enabledAt: now,
        lastAcceptedStep: acceptedStep,
      },
    });
    if (activated.count !== 1) return false;
    await tx.twoFactorRecoveryCode.deleteMany({ where: { userId } });
    await tx.twoFactorRecoveryCode.createMany({
      data: recoveryCodes.map((recoveryCode) => ({ userId, codeHash: hashRecoveryCode(recoveryCode) })),
    });
    return true;
  });
  if (!updated) throw new AppError(400, "TWO_FACTOR_SETUP_EXPIRED", "Two-factor setup expired. Start setup again.");
  return recoveryCodes;
}

export async function requestDisableTwoFactorSms(
  userId: string,
  currentPassword: string,
): Promise<{ maskedPhone: string }> {
  const account = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true, phoneNumber: true },
  });
  if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
  await verifyCurrentPassword(account.passwordHash, currentPassword);

  const factor = await prisma.userTwoFactor.findUnique({
    where: { userId },
    select: { enabledAt: true, method: true, phoneNumber: true },
  });
  if (!factor?.enabledAt) throw new AppError(409, "TWO_FACTOR_NOT_ENABLED", "Two-factor authentication is not enabled.");
  if (factor.method !== "sms") {
    throw new AppError(400, "TWO_FACTOR_NOT_SMS", "Your account uses an authenticator app. Enter a code from your app or a recovery code.");
  }
  const phone = factor.phoneNumber ?? account.phoneNumber;
  if (!phone || !isTwilioConfigured()) {
    throw new AppError(503, "TWILIO_NOT_CONFIGURED", "Twilio SMS is not available. Use one of your recovery codes instead.");
  }

  const { codeHash } = await sendTwilioSmsOtp(
    phone,
    `two-factor-disable:${userId}`,
    (code) => `Your SkillBridge code to turn off two-factor authentication is ${code}. It expires in 10 minutes.`,
  );
  const expiresAt = new Date(Date.now() + SETUP_TTL_MS);

  await prisma.userTwoFactor.update({
    where: { userId },
    data: {
      pendingSmsCodeHash: codeHash,
      pendingSmsExpiresAt: expiresAt,
      pendingSmsAttempts: 0,
    },
  });

  return { maskedPhone: maskPhoneNumber(phone) };
}

export async function disableTwoFactor(userId: string, currentPassword: string, code: string): Promise<void> {
  const account = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true, phoneNumber: true },
  });
  if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
  await verifyCurrentPassword(account.passwordHash, currentPassword);

  const now = new Date();
  const factor = await prisma.userTwoFactor.findUnique({
    where: { userId },
    select: {
      enabledAt: true,
      method: true,
      phoneNumber: true,
      secretEncrypted: true,
      lastAcceptedStep: true,
      pendingSmsCodeHash: true,
      pendingSmsExpiresAt: true,
      pendingSmsAttempts: true,
    },
  });
  if (!factor?.enabledAt) throw new AppError(409, "TWO_FACTOR_NOT_ENABLED", "Two-factor authentication is not enabled.");

  const method: TwoFactorMethod = factor.method === "sms" ? "sms" : "authenticator";
  let acceptedStep: bigint | null = null;
  let smsCodeAccepted = false;

  if (method === "sms") {
    const phone = factor.phoneNumber ?? account.phoneNumber;
    const hasPendingSms = factor.pendingSmsExpiresAt && factor.pendingSmsExpiresAt > now && factor.pendingSmsAttempts < MAX_SMS_ATTEMPTS;
    if (phone && isTwilioConfigured() && (hasPendingSms || factor.pendingSmsCodeHash === null)) {
      smsCodeAccepted = await verifyTwilioSmsOtp(
        phone,
        code,
        `two-factor-disable:${userId}`,
        factor.pendingSmsCodeHash,
      );
    }
  } else if (factor.secretEncrypted) {
    acceptedStep = matchingTotpStep(decryptTotpSecret(factor.secretEncrypted), code, now.getTime(), factor.lastAcceptedStep);
  }

  const recoveryHash = !smsCodeAccepted && acceptedStep === null ? hashRecoveryCode(normalizeRecoveryCode(code)) : null;
  const recoveryExists = recoveryHash
    ? await prisma.twoFactorRecoveryCode.findFirst({ where: { userId, codeHash: recoveryHash, usedAt: null }, select: { id: true } })
    : true;

  if (!smsCodeAccepted && acceptedStep === null && !recoveryExists) {
    if (method === "sms") {
      await prisma.userTwoFactor.updateMany({
        where: { userId, pendingSmsAttempts: { lt: MAX_SMS_ATTEMPTS } },
        data: { pendingSmsAttempts: { increment: 1 } },
      });
      throw invalidSmsCode();
    }
    throw invalidAuthenticatorCode();
  }

  const disabled = await prisma.$transaction(async (tx) => {
    if (acceptedStep !== null) {
      const advanced = await tx.userTwoFactor.updateMany({
        where: {
          userId,
          enabledAt: { not: null },
          OR: [{ lastAcceptedStep: null }, { lastAcceptedStep: { lt: acceptedStep } }],
        },
        data: { lastAcceptedStep: acceptedStep },
      });
      if (advanced.count !== 1) return false;
    } else if (!smsCodeAccepted) {
      const used = await tx.twoFactorRecoveryCode.updateMany({
        where: { userId, codeHash: recoveryHash!, usedAt: null },
        data: { usedAt: now },
      });
      if (used.count !== 1) return false;
    }

    const deleted = await tx.userTwoFactor.deleteMany({ where: { userId, enabledAt: { not: null } } });
    await tx.twoFactorLoginChallenge.deleteMany({ where: { userId } });
    return deleted.count === 1;
  });

  if (!disabled) throw method === "sms" ? invalidSmsCode() : invalidAuthenticatorCode();
}

function verifyCurrentPassword(passwordHash: string, currentPassword: string): Promise<void> {
  if (passwordHash.startsWith("oauth-only$")) {
    throw new AppError(409, "TWO_FACTOR_PASSWORD_REQUIRED", "Set a password for your account before enabling or disabling two-factor authentication.");
  }
  return verifyPassword(passwordHash, currentPassword).then((matches) => {
    if (!matches) throw new AppError(400, "CURRENT_PASSWORD_INCORRECT", "Your current password is incorrect.");
  });
}

function hashOpaqueToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function invalidLoginChallenge(): AppError {
  return new AppError(400, "TWO_FACTOR_CHALLENGE_INVALID", "This sign-in challenge is invalid or expired. Log in again.");
}

function invalidAuthenticatorCode(): AppError {
  return new AppError(400, "TWO_FACTOR_CODE_INVALID", "The authenticator or recovery code is invalid. Please try again.");
}

function invalidSmsCode(): AppError {
  return new AppError(400, "TWO_FACTOR_CODE_INVALID", "The SMS or recovery code is invalid. Please try again.");
}
