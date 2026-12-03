import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { env } from "../../config/env";
import { AppError } from "../../utils/appError";

const E164_PHONE_REGEX = /^\+[1-9]\d{6,14}$/;
const SIX_DIGIT_CODE_REGEX = /^\d{6}$/;

export function isTwilioVerifyConfigured(): boolean {
  return Boolean(env.twilioAccountSid && env.twilioAuthToken && env.twilioVerifyServiceSid);
}

export function isTwilioMessagingConfigured(): boolean {
  return Boolean(env.twilioAccountSid && env.twilioAuthToken && env.twilioFromNumber);
}

export function isTwilioConfigured(): boolean {
  return isTwilioVerifyConfigured() || isTwilioMessagingConfigured();
}

export function normalizePhoneNumber(raw: string): string {
  const compact = raw.trim().replace(/[\s()-]+/g, "");
  if (!E164_PHONE_REGEX.test(compact)) {
    throw new AppError(
      400,
      "PHONE_NUMBER_INVALID",
      "Enter a valid phone number in international E.164 format (for example, +2347071520394).",
    );
  }
  return compact;
}

export function maskPhoneNumber(phone: string): string {
  if (phone.length <= 6) return `${phone.slice(0, 2)}••••`;
  const prefix = phone.slice(0, Math.min(4, phone.length - 4));
  const suffix = phone.slice(-4);
  return `${prefix}••••${suffix}`;
}

export async function sendTwilioSmsOtp(
  phoneNumber: string,
  context: string,
  formatBody?: (code: string) => string,
): Promise<{ codeHash: string | null }> {
  if (!isTwilioConfigured()) {
    throw new AppError(
      503,
      "TWILIO_NOT_CONFIGURED",
      "Twilio SMS verification is not configured on this server yet.",
    );
  }

  const normalizedPhone = normalizePhoneNumber(phoneNumber);

  if (isTwilioVerifyConfigured()) {
    await postTwilioForm(
      `https://verify.twilio.com/v2/Services/${encodeURIComponent(env.twilioVerifyServiceSid!)}/Verifications`,
      { To: normalizedPhone, Channel: "sms" },
    );
    return { codeHash: null };
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const body = formatBody
    ? formatBody(code)
    : `Your SkillBridge verification code is ${code}. It expires in 10 minutes.`;

  await postTwilioForm(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(env.twilioAccountSid!)}/Messages.json`,
    {
      To: normalizedPhone,
      From: env.twilioFromNumber!,
      Body: body,
    },
  );

  return { codeHash: hashSmsOtp(context, normalizedPhone, code) };
}

export async function verifyTwilioSmsOtp(
  phoneNumber: string,
  code: string,
  context: string,
  expectedCodeHash: string | null,
): Promise<boolean> {
  const cleanCode = code.trim();
  if (!SIX_DIGIT_CODE_REGEX.test(cleanCode)) return false;
  const normalizedPhone = normalizePhoneNumber(phoneNumber);

  if (expectedCodeHash !== null) {
    return isMatchingSmsOtp(expectedCodeHash, context, normalizedPhone, cleanCode);
  }

  if (!isTwilioVerifyConfigured()) return false;

  const payload = await postTwilioForm(
    `https://verify.twilio.com/v2/Services/${encodeURIComponent(env.twilioVerifyServiceSid!)}/VerificationCheck`,
    { To: normalizedPhone, Code: cleanCode },
    { allowNotFoundAsFalse: true },
  );

  return payload?.status === "approved";
}

function getSmsOtpKey(): Buffer {
  if (env.twoFactorEncryptionKey) return env.twoFactorEncryptionKey;
  if (env.twilioAuthToken) {
    return createHash("sha256").update(`skillbridge-twilio-otp:${env.twilioAuthToken}`).digest();
  }
  throw new AppError(503, "TWILIO_NOT_CONFIGURED", "Twilio SMS verification is not configured on this server yet.");
}

function hashSmsOtp(context: string, phoneNumber: string, code: string): string {
  return createHmac("sha256", getSmsOtpKey())
    .update(`${context}:${phoneNumber}:${code}`)
    .digest("hex");
}

function isMatchingSmsOtp(expectedHex: string, context: string, phoneNumber: string, code: string): boolean {
  const actual = Buffer.from(hashSmsOtp(context, phoneNumber, code), "hex");
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

interface TwilioApiErrorPayload {
  code?: number;
  message?: string;
  status?: number;
}

async function postTwilioForm(
  url: string,
  params: Record<string, string>,
  options: { allowNotFoundAsFalse?: boolean } = {},
): Promise<Record<string, unknown> | null> {
  const accountSid = env.twilioAccountSid;
  const authToken = env.twilioAuthToken;
  if (!accountSid || !authToken) {
    throw new AppError(503, "TWILIO_NOT_CONFIGURED", "Twilio credentials are missing on this server.");
  }

  const credentials = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams(params).toString(),
  });

  const payload = (await response.json().catch(() => null)) as
    | (Record<string, unknown> & TwilioApiErrorPayload)
    | null;

  if (response.ok) return payload;

  if (options.allowNotFoundAsFalse && (response.status === 404 || payload?.code === 20404)) {
    return null;
  }

  throw mapTwilioError(response.status, payload);
}

function mapTwilioError(status: number, payload: TwilioApiErrorPayload | null): AppError {
  const code = payload?.code;
  if (code === 21608 || code === 21219) {
    return new AppError(
      400,
      "TWILIO_TRIAL_UNVERIFIED_NUMBER",
      "Your Twilio trial account can only send SMS to phone numbers verified in your Twilio Console.",
    );
  }
  if (code === 21211 || code === 60200) {
    return new AppError(
      400,
      "PHONE_NUMBER_INVALID",
      "Twilio rejected that phone number. Use international E.164 format (for example, +2347071520394).",
    );
  }
  if (code === 60203 || status === 429) {
    return new AppError(
      429,
      "TWILIO_RATE_LIMITED",
      "Too many SMS verification attempts. Wait a few minutes and try again.",
    );
  }
  if (code === 20003 || status === 401) {
    return new AppError(
      503,
      "TWILIO_CREDENTIALS_INVALID",
      "Twilio rejected the server Account SID or Auth Token. Check your server configuration.",
    );
  }
  if (code === 20404) {
    return new AppError(
      503,
      "TWILIO_SERVICE_NOT_FOUND",
      "Twilio Verify Service SID was not found. Check TWILIO_VERIFY_SERVICE_SID.",
    );
  }

  return new AppError(
    502,
    "TWILIO_DELIVERY_FAILED",
    "Could not send the SMS verification code via Twilio. Please try again.",
  );
}
