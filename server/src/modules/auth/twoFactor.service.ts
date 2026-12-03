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

const LOGIN_CHALLENGE_TTL_MS = 5 * 60 * 1000;
const SETUP_TTL_MS = 10 * 60 * 1000;

export interface TwoFactorLoginChallenge {
  twoFactorRequired: true;
  challengeToken: string;
}

export interface CompletedTwoFactorLogin {
  user: AuthUser;
  session: CreatedSession;
}

export async function isTwoFactorEnabled(userId: string): Promise<boolean> {
  const factor = await prisma.userTwoFactor.findUnique({ where: { userId }, select: { enabledAt: true } });
  return Boolean(factor?.enabledAt);
}

export async function createTwoFactorLoginChallenge(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  await prisma.twoFactorLoginChallenge.upsert({
    where: { userId },
    create: {
      userId,
      tokenHash: hashOpaqueToken(token),
      expiresAt: new Date(now.getTime() + LOGIN_CHALLENGE_TTL_MS),
    },
    update: {
      tokenHash: hashOpaqueToken(token),
      createdAt: now,
      expiresAt: new Date(now.getTime() + LOGIN_CHALLENGE_TTL_MS),
    },
  });
  return token;
}

export async function verifyTwoFactorLogin(challengeToken: string, code: string): Promise<CompletedTwoFactorLogin> {
  const now = new Date();
  const challenge = await prisma.twoFactorLoginChallenge.findUnique({
    where: { tokenHash: hashOpaqueToken(challengeToken) },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      user: {
        select: {
          ...authUserSelect,
          twoFactor: { select: { enabledAt: true, secretEncrypted: true, lastAcceptedStep: true } },
        },
      },
    },
  });
  if (!challenge || challenge.expiresAt <= now) throw invalidLoginChallenge();
  if (challenge.user.suspendedAt) throw new AppError(403, "ACCOUNT_SUSPENDED", "This account is suspended. Contact SkillBridge support.");

  const factor = challenge.user.twoFactor;
  if (!factor?.enabledAt || !factor.secretEncrypted) throw invalidLoginChallenge();
  const secret = decryptTotpSecret(factor.secretEncrypted);
  const acceptedStep = matchingTotpStep(secret, code, now.getTime(), factor.lastAcceptedStep);
  const recoveryHash = acceptedStep === null ? hashRecoveryCode(code) : null;
  const recoveryCodeExists = recoveryHash
    ? await prisma.twoFactorRecoveryCode.findFirst({ where: { userId: challenge.userId, codeHash: recoveryHash, usedAt: null }, select: { id: true } })
    : true;
  if (acceptedStep === null && !recoveryCodeExists) throw invalidAuthenticatorCode();

  const consumed = await prisma.$transaction(async (tx) => {
    const claimed = await tx.twoFactorLoginChallenge.deleteMany({
      where: { id: challenge.id, userId: challenge.userId, expiresAt: { gt: now } },
    });
    if (claimed.count !== 1) return false;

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
  const factor = await prisma.userTwoFactor.findUnique({ where: { userId }, select: { enabledAt: true } });
  const recoveryCodesRemaining = factor?.enabledAt
    ? await prisma.twoFactorRecoveryCode.count({ where: { userId, usedAt: null } })
    : 0;
  return { enabled: Boolean(factor?.enabledAt), enabledAt: factor?.enabledAt ?? null, recoveryCodesRemaining, setupAvailable: Boolean(env.twoFactorEncryptionKey) };
}

export async function beginTwoFactorSetup(userId: string, currentPassword: string) {
  if (!env.twoFactorEncryptionKey) {
    throw new AppError(503, "TWO_FACTOR_SETUP_UNAVAILABLE", "Two-factor setup is not configured on this server yet.");
  }
  const account = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, passwordHash: true } });
  if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
  await verifyCurrentPassword(account.passwordHash, currentPassword);

  const current = await prisma.userTwoFactor.findUnique({ where: { userId }, select: { enabledAt: true } });
  if (current?.enabledAt) throw new AppError(409, "TWO_FACTOR_ALREADY_ENABLED", "Two-factor authentication is already enabled.");

  const secret = generateTotpSecret();
  const pendingSecretEncrypted = encryptTotpSecret(secret);
  const expiresAt = new Date(Date.now() + SETUP_TTL_MS);
  await prisma.userTwoFactor.upsert({
    where: { userId },
    create: { userId, pendingSecretEncrypted, pendingExpiresAt: expiresAt },
    update: { pendingSecretEncrypted, pendingExpiresAt: expiresAt, secretEncrypted: null, enabledAt: null, lastAcceptedStep: null },
  });

  return {
    secret,
    otpauthUrl: createTotpUri(secret, account.email),
    expiresAt: expiresAt.toISOString(),
  };
}

export async function enableTwoFactor(userId: string, code: string): Promise<string[]> {
  const now = new Date();
  const factor = await prisma.userTwoFactor.findUnique({
    where: { userId },
    select: { enabledAt: true, pendingSecretEncrypted: true, pendingExpiresAt: true },
  });
  if (factor?.enabledAt) throw new AppError(409, "TWO_FACTOR_ALREADY_ENABLED", "Two-factor authentication is already enabled.");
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
    await tx.twoFactorRecoveryCode.createMany({
      data: recoveryCodes.map((recoveryCode) => ({ userId, codeHash: hashRecoveryCode(recoveryCode) })),
    });
    return true;
  });
  if (!updated) throw new AppError(400, "TWO_FACTOR_SETUP_EXPIRED", "Two-factor setup expired. Start setup again.");
  return recoveryCodes;
}

export async function disableTwoFactor(userId: string, currentPassword: string, code: string): Promise<void> {
  const account = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
  await verifyCurrentPassword(account.passwordHash, currentPassword);

  const now = new Date();
  const factor = await prisma.userTwoFactor.findUnique({
    where: { userId },
    select: { enabledAt: true, secretEncrypted: true, lastAcceptedStep: true },
  });
  if (!factor?.enabledAt || !factor.secretEncrypted) throw new AppError(409, "TWO_FACTOR_NOT_ENABLED", "Two-factor authentication is not enabled.");

  const acceptedStep = matchingTotpStep(decryptTotpSecret(factor.secretEncrypted), code, now.getTime(), factor.lastAcceptedStep);
  const recoveryHash = acceptedStep === null ? hashRecoveryCode(code) : null;
  const recoveryExists = recoveryHash
    ? await prisma.twoFactorRecoveryCode.findFirst({ where: { userId, codeHash: recoveryHash, usedAt: null }, select: { id: true } })
    : true;
  if (acceptedStep === null && !recoveryExists) throw invalidAuthenticatorCode();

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
    } else {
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
  if (!disabled) throw invalidAuthenticatorCode();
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
