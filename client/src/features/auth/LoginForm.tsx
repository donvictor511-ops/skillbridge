import { useEffect, useState } from "react";
import type { FormEvent, ReactElement } from "react";
import { Link, useSearchParams } from "react-router";
import { paths } from "../../app/paths";
import { Button, ErrorMessage, Input } from "../../components/ui";
import { getApiErrorInfo } from "../../lib/apiError";
import { focusFirstInvalidField } from "../../lib/forms";
import { useLogin, useVerifyTwoFactorLogin } from "./authQueries";
import { getTwoFactorLoginChallenge, resendTwoFactorLoginSms } from "../../services/authService";
import { AccountAppealForm } from "./AccountAppealForm";
import { loginFormSchema, toFieldErrors } from "./authSchemas";
import { PasswordField } from "./PasswordField";

type FieldErrors = Record<string, string>;

const FIELD_ORDER = ["email", "password"] as const;

export function LoginForm({ onTwoFactorChallengeChange }: { onTwoFactorChallengeChange?: (active: boolean) => void } = {}): ReactElement {
  const loginMutation = useLogin();
  const twoFactorMutation = useVerifyTwoFactorLogin();
  const [searchParams, setSearchParams] = useSearchParams();
  const oauthChallengeRequired = searchParams.get("twoFactor") === "required";
  const [oauthCookieChallenge, setOauthCookieChallenge] = useState(oauthChallengeRequired);
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [twoFactorMethod, setTwoFactorMethod] = useState<"authenticator" | "sms">("authenticator");
  const [maskedPhone, setMaskedPhone] = useState<string | null>(null);
  const [resendingSms, setResendingSms] = useState(false);
  const [smsNotice, setSmsNotice] = useState<string | null>(null);
  const [authenticatorCode, setAuthenticatorCode] = useState("");

  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [suspendedLogin, setSuspendedLogin] = useState<{ email: string; password: string } | null>(null);

  useEffect(() => {
    if (!oauthChallengeRequired) return;
    onTwoFactorChallengeChange?.(true);
    void getTwoFactorLoginChallenge()
      .then((info) => {
        setTwoFactorMethod(info.method);
        setMaskedPhone(info.maskedPhone);
      })
      .catch(() => {
        // Keep generic prompt if challenge metadata is unavailable.
      });
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("twoFactor");
      return next;
    }, { replace: true });
  }, [oauthChallengeRequired, onTwoFactorChallengeChange, setSearchParams]);

  // When the user edits a field, its old error no longer applies.
  function clearFieldError(field: string): void {
    setFieldErrors((previous) => {
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setFormError(null);
    setSuspendedLogin(null);

    // 1. Quick checks in the browser (feedback only).
    const result = loginFormSchema.safeParse({ email, password });

    if (!result.success) {
      const errors = toFieldErrors(result.error);
      setFieldErrors(errors);
      focusFirstInvalidField(errors, FIELD_ORDER, "login");
      return;
    }

    setFieldErrors({});

    // 2. Ask the server. On success, the cached user changes and
    //    GuestRoute sends the person to the right page.
    loginMutation.mutate(result.data, {
      onSuccess: (response) => {
        if ("twoFactorRequired" in response) {
          setChallengeToken(response.challengeToken);
          setTwoFactorMethod(response.method);
          setMaskedPhone(response.maskedPhone);
          setSmsNotice(null);
          setFormError(null);
          onTwoFactorChallengeChange?.(true);
        }
      },
      onError: (error: unknown) => {
        const info = getApiErrorInfo(error);
        if (info.code === "ACCOUNT_SUSPENDED") setSuspendedLogin(result.data);
        const hasFieldErrors = Object.keys(info.fieldErrors).length > 0;

        setFieldErrors(info.fieldErrors);
        setFormError(hasFieldErrors ? null : info.message);
        focusFirstInvalidField(info.fieldErrors, FIELD_ORDER, "login");
      },
    });
  }

  function handleTwoFactorSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!challengeToken && !oauthCookieChallenge) return;
    setFormError(null);
    twoFactorMutation.mutate({ ...(challengeToken ? { challengeToken } : {}), code: authenticatorCode.trim() }, {
      onError: (error: unknown) => setFormError(getApiErrorInfo(error).message),
    });
  }

  async function handleResendSms(): Promise<void> {
    if (!challengeToken && !oauthCookieChallenge) return;
    setFormError(null);
    setSmsNotice(null);
    setResendingSms(true);
    try {
      const result = await resendTwoFactorLoginSms(challengeToken ?? undefined);
      setMaskedPhone(result.maskedPhone);
      setSmsNotice(`A new 6-digit SMS code was sent to ${result.maskedPhone}.`);
    } catch (error: unknown) {
      setFormError(getApiErrorInfo(error).message);
    } finally {
      setResendingSms(false);
    }
  }

  if (challengeToken || oauthCookieChallenge) {
    const isSms = twoFactorMethod === "sms";
    return <form onSubmit={handleTwoFactorSubmit} className="space-y-5">
      {formError ? <ErrorMessage title="Could not verify your sign-in" message={formError} /> : null}
      {smsNotice ? <p role="status" className="rounded-xl border border-brand/20 bg-brand/5 p-3 text-sm text-ink">{smsNotice}</p> : null}
      <p className="text-sm text-muted">
        {isSms
          ? `Enter the 6-digit code sent via SMS to ${maskedPhone ?? "your verified phone"}, or use one of your recovery codes.`
          : "Enter the 6-digit code from your authenticator app, or use one of your recovery codes."}
      </p>
      <Input
        id="login-two-factor-code"
        name="twoFactorCode"
        type="text"
        label={isSms ? "SMS or recovery code" : "Authenticator or recovery code"}
        autoComplete="one-time-code"
        autoCapitalize="characters"
        spellCheck={false}
        required
        maxLength={32}
        value={authenticatorCode}
        onChange={(event) => { setAuthenticatorCode(event.target.value); setFormError(null); }}
      />
      <Button type="submit" fullWidth loading={twoFactorMutation.isPending}>
        {twoFactorMutation.isPending ? "Verifying…" : "Verify and log in"}
      </Button>
      {isSms ? (
        <button type="button" disabled={resendingSms} onClick={() => void handleResendSms()} className="w-full rounded-control border border-line py-2 text-sm font-semibold text-ink hover:bg-page disabled:opacity-50">
          {resendingSms ? "Sending new SMS code…" : "Resend SMS code"}
        </button>
      ) : null}
      <button type="button" onClick={() => { setChallengeToken(null); setOauthCookieChallenge(false); setAuthenticatorCode(""); setSmsNotice(null); setFormError(null); onTwoFactorChallengeChange?.(false); }} className="w-full rounded-control py-2 text-sm font-semibold text-brand hover:underline">
        Use a different sign-in method
      </button>
    </form>;
  }

  return (
    <>
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {formError ? (
        <ErrorMessage title="Could not log in" message={formError} />
      ) : null}

      <Input
        id="login-email"
        name="email"
        type="email"
        label="Email"
        placeholder="you@example.com"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
          clearFieldError("email");
          setSuspendedLogin(null);
        }}
        error={fieldErrors.email}
      />

      <PasswordField
        id="login-password"
        name="password"
        label="Password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(event) => {
          setPassword(event.target.value);
          clearFieldError("password");
          setSuspendedLogin(null);
        }}
        error={fieldErrors.password}
      />
      <p className="-mt-3 text-xs text-muted">
        Your browser may offer to remember your password after you log in.
      </p>

      <div className="-mt-2 flex justify-end">
        <Link to={paths.forgotPassword} className="rounded-control text-sm font-semibold text-brand underline-offset-4 hover:underline">
          Forgot password?
        </Link>
      </div>

      <Button type="submit" fullWidth loading={loginMutation.isPending}>
        {loginMutation.isPending ? "Logging in..." : "Log in"}
      </Button>
    </form>
    {suspendedLogin ? <AccountAppealForm key={suspendedLogin.email} credentials={suspendedLogin} /> : null}
    </>
  );
}
