import { useState } from "react";
import type { FormEvent, ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "../../app/paths";
import { Button, ErrorMessage, Input } from "../../components/ui";
import { getApiErrorInfo } from "../../lib/apiError";
import { completePasswordReset, requestPasswordReset } from "../../services/authService";
import { forgotPasswordFormSchema, resetPasswordFormSchema } from "./authSchemas";
import { PasswordField } from "./PasswordField";

export function ForgotPasswordForm(): ReactElement {
  const [email, setEmail] = useState("");
  const [smsCode, setSmsCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [delivery, setDelivery] = useState<"email" | "sms" | null>(null);
  const [isDone, setIsDone] = useState(false);

  async function handleRequest(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    const result = forgotPasswordFormSchema.safeParse({ email });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Enter your email address.");
      return;
    }

    setIsSending(true);
    try {
      const response = await requestPasswordReset(result.data.email);
      setNotice(response.message);
      setDelivery(response.delivery);
    } catch (requestError: unknown) {
      setError(getApiErrorInfo(requestError).message);
    } finally {
      setIsSending(false);
    }
  }

  async function handleSmsReset(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);

    if (!/^\d{6}$/.test(smsCode.trim())) {
      setError("Enter the 6-digit SMS code sent to your phone.");
      return;
    }
    const parsedPassword = resetPasswordFormSchema.safeParse({ password });
    if (!parsedPassword.success) {
      setError(parsedPassword.error.issues[0]?.message ?? "Enter a valid new password.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsResetting(true);
    try {
      await completePasswordReset({
        email: email.trim().toLowerCase(),
        code: smsCode.trim(),
        password: parsedPassword.data.password,
      });
      setIsDone(true);
    } catch (resetError: unknown) {
      setError(getApiErrorInfo(resetError).message);
    } finally {
      setIsResetting(false);
    }
  }

  if (isDone) {
    return (
      <div className="space-y-5">
        <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-900">
          Your password has been updated. You can log in with your new password now.
        </div>
        <Link to={paths.login} className="inline-flex min-h-11 w-full items-center justify-center rounded-control bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover">
          Log in
        </Link>
      </div>
    );
  }

  if (delivery === "email") {
    return (
      <div className="space-y-5">
        <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-900">
          If an account exists for <strong>{email}</strong>, reset instructions are on the way. Check your inbox and spam folder.
        </div>
        <Link to={paths.login} className="inline-flex min-h-11 w-full items-center justify-center rounded-control border border-line px-4 text-sm font-semibold text-ink transition-colors hover:bg-page">
          Back to log in
        </Link>
      </div>
    );
  }

  if (delivery === "sms") {
    return (
      <form onSubmit={handleSmsReset} noValidate className="space-y-5">
        {error ? <ErrorMessage title="Could not reset password" message={error} /> : null}
        {notice ? (
          <div role="status" className="rounded-2xl border border-brand/20 bg-brand/5 p-4 text-sm leading-6 text-ink">
            {notice}
          </div>
        ) : null}
        <Input
          id="forgot-sms-code"
          name="code"
          type="text"
          label="6-digit SMS code"
          placeholder="123456"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          maxLength={6}
          value={smsCode}
          onChange={(event) => setSmsCode(event.target.value)}
        />
        <PasswordField
          id="forgot-new-password"
          name="password"
          label="New password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <PasswordField
          id="forgot-confirm-password"
          name="confirmPassword"
          label="Confirm new password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
        />
        <Button type="submit" fullWidth loading={isResetting}>
          {isResetting ? "Updating password..." : "Reset password"}
        </Button>
        <button
          type="button"
          onClick={() => { setDelivery(null); setSmsCode(""); setError(null); setNotice(null); }}
          className="w-full rounded-control py-2 text-sm font-semibold text-brand hover:underline"
        >
          Request a new code
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={handleRequest} noValidate className="space-y-5">
      {error ? <ErrorMessage title="Could not send reset instructions" message={error} /> : null}
      <Input
        id="forgot-email"
        name="email"
        type="email"
        label="Email address"
        placeholder="you@example.com"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <Button type="submit" fullWidth loading={isSending}>
        {isSending ? "Sending code..." : "Send reset code"}
      </Button>
      <p className="text-center text-sm text-muted">
        Remember your password? <Link to={paths.login} className="font-semibold text-brand hover:underline">Log in</Link>
      </p>
    </form>
  );
}
