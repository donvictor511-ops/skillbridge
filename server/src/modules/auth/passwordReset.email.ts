import { env } from "../../config/env";

export function isPasswordResetEmailConfigured(): boolean {
  return Boolean(
    (env.brevoApiKey && env.brevoFromEmail) ||
      (env.resendApiKey && env.resendFromEmail),
  );
}

export const isTransactionalEmailConfigured = isPasswordResetEmailConfigured;

export async function sendPasswordResetEmail(recipient: string, resetUrl: string): Promise<void> {
  const text = `We received a request to reset your SkillBridge password. Use this link within 30 minutes:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`;
  const html = buildEmailHtml(
    "Reset your password",
    "We received a request to reset your SkillBridge password. Use the button below within 30 minutes.",
    "Choose a new password",
    resetUrl,
    "If you did not request this, you can safely ignore this email. Your password will not change.",
  );
  await sendTransactionalEmail(recipient, "Reset your SkillBridge password", text, html);
}

export async function sendEmailChangeVerificationEmail(recipient: string, verificationUrl: string): Promise<void> {
  const text = `Confirm your new SkillBridge email address by opening this link within 30 minutes:\n\n${verificationUrl}\n\nYour current email remains active until you confirm this change. If you did not request this, ignore this message.`;
  const html = buildEmailHtml(
    "Confirm your new email",
    "Confirm this address to finish updating your SkillBridge account. Your current email will remain active until you confirm.",
    "Confirm email address",
    verificationUrl,
    "If you did not request this change, you can ignore this email. Your account email will not change.",
  );
  await sendTransactionalEmail(recipient, "Confirm your SkillBridge email address", text, html);
}

export async function sendEmailChangeNotificationEmail(recipient: string): Promise<void> {
  const subject = "Your SkillBridge account email was changed";
  const text = "The email address on your SkillBridge account was changed. If you did not make this change, contact SkillBridge support and secure your account.";
  const html = buildEmailHtml(
    "Your account email changed",
    "The email address on your SkillBridge account was changed.",
    "Go to SkillBridge",
    env.clientOrigin,
    "If you did not make this change, contact SkillBridge support and secure your account.",
  );
  await sendTransactionalEmail(recipient, subject, text, html);
}

async function sendTransactionalEmail(recipient: string, subject: string, text: string, html: string): Promise<void> {
  if (env.brevoApiKey && env.brevoFromEmail) {
    const { name, email } = parseSender(env.brevoFromEmail);
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": env.brevoApiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name, email },
        to: [{ email: recipient }],
        subject,
        textContent: text,
        htmlContent: html,
      }),
    });
    if (!response.ok) throw new Error(`Brevo returned status ${response.status}.`);
    return;
  }

  if (!env.resendApiKey || !env.resendFromEmail) {
    throw new Error("Transactional email is not configured.");
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: env.resendFromEmail, to: [recipient], subject, text, html }),
  });
  if (!response.ok) throw new Error(`Resend returned status ${response.status}.`);
}

function buildEmailHtml(title: string, description: string, button: string, url: string, footer: string): string {
  return `<div style="margin:0;background:#f4f7fb;padding:36px 16px;font-family:Arial,sans-serif;color:#14213d"><div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:18px;padding:36px"><div style="font-size:14px;font-weight:700;letter-spacing:.04em;color:#2563eb">SKILLBRIDGE</div><h1 style="margin:20px 0 12px;font-size:26px">${escapeHtml(title)}</h1><p style="line-height:1.6;color:#475569">${escapeHtml(description)}</p><p style="margin:28px 0"><a href="${escapeHtml(url)}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:10px">${escapeHtml(button)}</a></p><p style="line-height:1.6;color:#64748b;font-size:13px">${escapeHtml(footer)}</p></div></div>`;
}

function escapeHtml(value: string): string {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => entities[character]!);
}

function parseSender(value: string): { name: string; email: string } {
  const match = value.match(/^\s*(.*?)\s*<([^<>\s]+)>\s*$/);
  if (match) return { name: match[1] || "SkillBridge", email: match[2] };
  return { name: "SkillBridge", email: value.trim() };
}
