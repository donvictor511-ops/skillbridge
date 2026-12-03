import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import axios from "axios";
import { Eye, EyeOff, KeyRound, MonitorSmartphone, ShieldCheck } from "lucide-react";
import { paths } from "../../app/paths";
import { authKeys } from "../auth/authQueries";
import { profileRootKey } from "../../lib/queryKeys";
import { Card } from "../../components/ui/Card";
import { ErrorMessage } from "../../components/ui/ErrorMessage";
import { Spinner } from "../../components/ui/Spinner";
import {
  changePassword,
  disableTwoFactor,
  enableTwoFactor,
  getAccountSessions,
  getTwoFactorStatus,
  requestDisableTwoFactorSms,
  signOutAllSessions,
  signOutOtherSessions,
  startTwoFactorSetup,
} from "./settingsService";
import { SettingsFrame } from "./SettingsFrame";
import type { AccountSession, TwoFactorMethod, TwoFactorSetupDetails } from "./settingsService";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function SecuritySessionsSettingsPage({ embedded = false }: { embedded?: boolean }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const sessions = useQuery({ queryKey: ["settings", "sessions"], queryFn: getAccountSessions, retry: false });
  const twoFactor = useQuery({ queryKey: ["settings", "two-factor"], queryFn: getTwoFactorStatus, retry: false });
  const revokeOthers = useMutation({ mutationFn: signOutOtherSessions, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settings", "sessions"] }) });
  const revokeAll = useMutation({ mutationFn: signOutAllSessions, onSuccess: () => {
    queryClient.setQueryData(authKeys.me, null);
    queryClient.removeQueries({ queryKey: profileRootKey });
    queryClient.removeQueries({ queryKey: ["settings"] });
    navigate(paths.login, { replace: true });
  } });
  const passwordMutation = useMutation({ mutationFn: changePassword, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settings", "sessions"] }) });
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [twoFactorMessage, setTwoFactorMessage] = useState<string | null>(null);
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);
  const [setupDetails, setSetupDetails] = useState<TwoFactorSetupDetails | null>(null);
  const [selectedMethod, setSelectedMethod] = useState<TwoFactorMethod | null>(null);
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [disablePassword, setDisablePassword] = useState("");
  const [sendingDisableSms, setSendingDisableSms] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  const setupMethod: TwoFactorMethod =
    selectedMethod ?? (twoFactor.data?.smsSetupAvailable ? "sms" : "authenticator");
  const setupPhone = phoneDraft ?? twoFactor.data?.phoneNumber ?? "";

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setPasswordMessage(null);
    setPasswordError(null);
    const form = new FormData(formElement);
    const currentPassword = String(form.get("currentPassword") ?? "");
    const newPassword = String(form.get("newPassword") ?? "");
    const confirmPassword = String(form.get("confirmPassword") ?? "");
    if (newPassword !== confirmPassword) { setPasswordError("The new passwords do not match."); return; }
    if (newPassword.length < 8) { setPasswordError("Your new password must be at least 8 characters."); return; }
    try {
      const result = await passwordMutation.mutateAsync({ currentPassword, newPassword });
      setPasswordMessage(`Password updated. ${result.signedOutSessions} other session${result.signedOutSessions === 1 ? " was" : "s were"} signed out.`);
      formElement.reset();
    } catch (error) {
      const apiMessage = axios.isAxiosError(error) ? error.response?.data?.error?.message : null;
      setPasswordError(typeof apiMessage === "string" ? apiMessage : "Could not change your password. Check your current password and try again.");
    }
  }

  async function signOutOthers() {
    if (!window.confirm("Sign out every other active SkillBridge session? This browser will stay signed in.")) return;
    setSessionMessage(null);
    setSessionError(null);
    try {
      const count = await revokeOthers.mutateAsync();
      setSessionMessage(`${count} other session${count === 1 ? " was" : "s were"} signed out.`);
    } catch { setSessionError("Could not sign out other sessions. Please try again."); }
  }

  async function signOutEverywhere() {
    if (!window.confirm("Sign out of SkillBridge on all devices, including this browser? You will need to sign in again.")) return;
    setSessionError(null);
    try { await revokeAll.mutateAsync(); }
    catch { setSessionError("Could not sign out all devices. Please try again."); }
  }

  async function startTwoFactor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setTwoFactorMessage(null);
    setTwoFactorError(null);
    try {
      const details = await startTwoFactorSetup(
        String(form.get("twoFactorSetupPassword") ?? ""),
        setupMethod,
        setupMethod === "sms" ? setupPhone : undefined,
      );
      setSetupDetails(details);
      setTwoFactorMessage(
        details.method === "sms"
          ? `Setup started. A 6-digit SMS code was sent to ${details.maskedPhone}.`
          : "Setup started. Add this key to your authenticator app, then enter its current code.",
      );
    } catch (error) {
      setTwoFactorError(readApiMessage(error, "Could not start two-factor setup. Check your details and try again."));
    }
  }

  async function finishTwoFactorSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setTwoFactorMessage(null);
    setTwoFactorError(null);
    try {
      const result = await enableTwoFactor(String(form.get("twoFactorSetupCode") ?? "").trim());
      setRecoveryCodes(result.recoveryCodes);
      setSetupDetails(null);
      setTwoFactorMessage("Two-factor authentication is enabled. Save your recovery codes now; they will only be shown once.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["settings", "two-factor"] }),
        queryClient.invalidateQueries({ queryKey: authKeys.me }),
      ]);
    } catch (error) {
      setTwoFactorError(readApiMessage(error, "Could not verify that code. Check the code and try again."));
    }
  }

  async function sendDisableSms() {
    if (!disablePassword) {
      setTwoFactorError("Enter your current password first so we can send your SMS verification code.");
      return;
    }
    setTwoFactorMessage(null);
    setTwoFactorError(null);
    setSendingDisableSms(true);
    try {
      const result = await requestDisableTwoFactorSms(disablePassword);
      setTwoFactorMessage(`A 6-digit SMS code was sent to ${result.maskedPhone}.`);
    } catch (error) {
      setTwoFactorError(readApiMessage(error, "Could not send an SMS code. You can also use a recovery code."));
    } finally {
      setSendingDisableSms(false);
    }
  }

  async function turnOffTwoFactor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setTwoFactorMessage(null);
    setTwoFactorError(null);
    try {
      await disableTwoFactor({
        currentPassword: disablePassword,
        code: String(form.get("twoFactorDisableCode") ?? "").trim(),
      });
      setRecoveryCodes(null);
      setSetupDetails(null);
      setDisablePassword("");
      setTwoFactorMessage("Two-factor authentication is disabled.");
      formElement.reset();
      await queryClient.invalidateQueries({ queryKey: ["settings", "two-factor"] });
    } catch (error) {
      setTwoFactorError(readApiMessage(error, "Could not disable two-factor authentication. Check your password and code."));
    }
  }

  async function copyRecoveryCodes() {
    if (!recoveryCodes) return;
    setTwoFactorError(null);
    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"));
      setTwoFactorMessage("Recovery codes copied. Store them somewhere safe.");
    } catch {
      setTwoFactorError("Copy was blocked by this browser. Select and copy the codes manually.");
    }
  }

  const canSetupAny = Boolean(twoFactor.data && (twoFactor.data.smsSetupAvailable || twoFactor.data.setupAvailable));

  return <SettingsFrame section="security" embedded={embedded}>
    {sessionError ? <ErrorMessage title="Session action failed" message={sessionError} /> : null}
    {sessionMessage ? <p role="status" className="rounded-xl border border-success/30 bg-success/10 p-3 text-sm text-ink">{sessionMessage}</p> : null}
    <Card>
      <h3 className="flex items-center gap-2 font-semibold text-navy"><MonitorSmartphone className="h-5 w-5 text-brand" />Active sign-ins</h3>
      <p className="mt-2 text-sm text-muted">Sessions expire after 7 days. SkillBridge does not store browser or device names, so use the sign-in time to identify a session.</p>
      {sessions.isPending ? <div className="mt-4"><Spinner label="Loading active sessions" /></div> : sessions.isError ? <p role="alert" className="mt-3 text-sm text-danger-strong">Could not load active sign-ins.</p> : sessions.data?.length ? <ul className="mt-4 divide-y divide-line">{sessions.data.map((session) => <SessionRow key={session.id} session={session} />)}</ul> : <p className="mt-4 text-sm text-muted">No active sessions were found.</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"><p className="text-sm text-muted">{sessions.data?.filter((session) => !session.isCurrent).length ?? 0} other active sessions</p><button type="button" disabled={revokeOthers.isPending || (sessions.data?.filter((session) => !session.isCurrent).length ?? 0) === 0} onClick={() => void signOutOthers()} className="min-h-10 rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink hover:bg-page disabled:cursor-not-allowed disabled:opacity-50">{revokeOthers.isPending ? "Signing out…" : "Sign out other sessions"}</button></div>
    </Card>

    <Card>
      <h3 className="flex items-center gap-2 font-semibold text-navy"><KeyRound className="h-5 w-5 text-brand" />Change password</h3>
      <p className="mt-2 text-sm text-muted">Choose a new password you do not use on other sites. Changing it signs out your other active sessions.</p>
      <form onSubmit={(event) => void submitPassword(event)} className="mt-4 grid gap-4 sm:max-w-lg">
        <PasswordField name="currentPassword" label="Current password" autoComplete="current-password" />
        <PasswordField name="newPassword" label="New password" autoComplete="new-password" />
        <PasswordField name="confirmPassword" label="Confirm new password" autoComplete="new-password" />
        {passwordError ? <ErrorMessage title="Could not update password" message={passwordError} /> : null}
        {passwordMessage ? <p role="status" className="rounded-lg border border-success/30 bg-success/10 p-3 text-sm text-ink">{passwordMessage}</p> : null}
        <button type="submit" disabled={passwordMutation.isPending} className="min-h-10 justify-self-start rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50">{passwordMutation.isPending ? "Updating…" : "Update password"}</button>
      </form>
    </Card>

    <Card>
      <h3 className="flex items-center gap-2 font-semibold text-navy"><ShieldCheck className="h-5 w-5 text-brand" />Two-factor authentication</h3>
      <p className="mt-2 text-sm text-muted">Protect your account with Twilio SMS codes or an authenticator app. Recovery codes let you sign in if you lose access to your device.</p>
      <p className="mt-1 text-sm text-muted">Setup asks for your account password. If you only sign in with Google, GitHub, or LinkedIn, <Link to={paths.forgotPassword} className="font-semibold text-brand hover:underline">set a password first</Link>.</p>
      {twoFactorError ? <ErrorMessage className="mt-3" title="Two-factor verification failed" message={twoFactorError} /> : null}
      {twoFactorMessage ? <p role="status" className="mt-3 rounded-xl border border-success/30 bg-success/10 p-3 text-sm text-ink">{twoFactorMessage}</p> : null}
      {twoFactor.isPending ? <div className="mt-4"><Spinner label="Loading two-factor status" /></div> : null}
      {twoFactor.isError ? <p role="alert" className="mt-3 text-sm text-danger-strong">Could not load two-factor status.</p> : null}
      {twoFactor.data?.enabled ? <>
        <p className="mt-4 text-sm font-semibold text-success-strong">
          Two-factor authentication is on ({twoFactor.data.method === "sms" ? `Twilio SMS · ${twoFactor.data.maskedPhone ?? "verified phone"}` : "Authenticator app"}).
        </p>
        <p className="mt-1 text-sm text-muted">{twoFactor.data.recoveryCodesRemaining} recovery code{twoFactor.data.recoveryCodesRemaining === 1 ? "" : "s"} remaining.</p>
        <form onSubmit={(event) => void turnOffTwoFactor(event)} className="mt-4 grid gap-3 sm:max-w-lg">
          <div className="grid gap-1.5 text-sm font-semibold text-ink">
            <label htmlFor="twoFactorDisablePassword">Current password</label>
            <input id="twoFactorDisablePassword" required name="twoFactorDisablePassword" type="password" autoComplete="current-password" maxLength={128} value={disablePassword} onChange={(event) => setDisablePassword(event.target.value)} className="min-h-11 rounded-lg border border-line bg-surface px-3 font-normal" />
          </div>
          {twoFactor.data.method === "sms" ? (
            <button type="button" disabled={sendingDisableSms} onClick={() => void sendDisableSms()} className="min-h-10 justify-self-start rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink hover:bg-page disabled:opacity-50">
              {sendingDisableSms ? "Sending SMS code…" : "Send SMS code to turn off"}
            </button>
          ) : null}
          <label className="grid gap-1.5 text-sm font-semibold text-ink">
            {twoFactor.data.method === "sms" ? "SMS or recovery code" : "Authenticator or recovery code"}
            <input required name="twoFactorDisableCode" autoComplete="one-time-code" maxLength={32} className="min-h-11 rounded-lg border border-line bg-surface px-3 font-normal" />
          </label>
          <button type="submit" disabled={twoFactor.isFetching} className="min-h-10 justify-self-start rounded-lg border border-danger/40 px-4 py-2 text-sm font-semibold text-danger-strong hover:bg-danger/10 disabled:opacity-50">Turn off two-factor authentication</button>
        </form>
      </> : null}
      {twoFactor.data && !twoFactor.data.enabled && !canSetupAny ? <p className="mt-4 text-sm text-muted">Two-factor setup is temporarily unavailable. Configure Twilio SMS or TWO_FACTOR_ENCRYPTION_KEY on the server.</p> : null}
      {twoFactor.data && !twoFactor.data.enabled && canSetupAny && !setupDetails ? (
        <form onSubmit={(event) => void startTwoFactor(event)} className="mt-4 grid gap-3 sm:max-w-lg">
          <fieldset className="grid gap-2">
            <legend className="text-sm font-semibold text-ink">Verification method</legend>
            <div className="flex flex-wrap gap-3">
              {twoFactor.data.smsSetupAvailable ? (
                <label className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-ink">
                  <input type="radio" name="twoFactorMethod" value="sms" checked={setupMethod === "sms"} onChange={() => setSelectedMethod("sms")} />
                  Twilio SMS
                </label>
              ) : null}
              {twoFactor.data.setupAvailable ? (
                <label className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-ink">
                  <input type="radio" name="twoFactorMethod" value="authenticator" checked={setupMethod === "authenticator"} onChange={() => setSelectedMethod("authenticator")} />
                  Authenticator app
                </label>
              ) : null}
            </div>
          </fieldset>
          {setupMethod === "sms" ? (
            <label className="grid gap-1.5 text-sm font-semibold text-ink">
              Phone number (international format)
              <input required name="twoFactorPhoneNumber" type="tel" autoComplete="tel" placeholder="+2347071520394" maxLength={24} value={setupPhone} onChange={(event) => setPhoneDraft(event.target.value)} className="min-h-11 rounded-lg border border-line bg-surface px-3 font-normal" />
            </label>
          ) : null}
          <label className="grid gap-1.5 text-sm font-semibold text-ink">Confirm your current password<input required name="twoFactorSetupPassword" type="password" autoComplete="current-password" maxLength={128} className="min-h-11 rounded-lg border border-line bg-surface px-3 font-normal" /></label>
          <button type="submit" className="min-h-10 justify-self-start rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover">
            {setupMethod === "sms" ? "Send SMS setup code" : "Set up authenticator app"}
          </button>
        </form>
      ) : null}
      {setupDetails ? <div className="mt-4 space-y-4 rounded-xl border border-line bg-page p-4">
        {setupDetails.method === "sms" ? (
          <p className="text-sm text-ink">Enter the 6-digit SMS code sent to <strong>{setupDetails.maskedPhone}</strong>. It expires {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(setupDetails.expiresAt))}.</p>
        ) : (
          <>
            <p className="text-sm text-ink">In your authenticator app, add a time-based account using this setup key. It expires {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(setupDetails.expiresAt))}.</p>
            <code className="block break-all rounded-lg bg-surface p-3 text-sm font-semibold tracking-wider text-navy">{setupDetails.secret}</code>
            <a href={setupDetails.otpauthUrl} className="inline-flex min-h-10 items-center rounded-lg border border-line bg-surface px-3 text-sm font-semibold text-brand hover:bg-brand/5">Open in authenticator app</a>
          </>
        )}
        <form onSubmit={(event) => void finishTwoFactorSetup(event)} className="grid gap-3 sm:max-w-lg">
          <label className="grid gap-1.5 text-sm font-semibold text-ink">Enter the 6-digit code<input required name="twoFactorSetupCode" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} className="min-h-11 rounded-lg border border-line bg-surface px-3 font-normal" /></label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="min-h-10 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover">Verify and enable</button>
            <button type="button" onClick={() => setSetupDetails(null)} className="min-h-10 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink hover:bg-page">Cancel</button>
          </div>
        </form>
      </div> : null}
      {recoveryCodes ? <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
        <p className="font-semibold text-navy">Save these recovery codes</p>
        <p className="mt-1 text-sm text-muted">Each code works once. SkillBridge cannot show them again after you leave this screen.</p>
        <ul className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm text-ink sm:grid-cols-3">{recoveryCodes.map((code) => <li key={code} className="rounded-lg bg-surface px-2 py-1.5">{code}</li>)}</ul>
        <button type="button" onClick={() => void copyRecoveryCodes()} className="mt-3 min-h-9 rounded-lg border border-line bg-surface px-3 text-sm font-semibold text-ink hover:bg-page">Copy recovery codes</button>
        <button type="button" onClick={() => setRecoveryCodes(null)} className="ml-2 mt-3 min-h-9 rounded-lg px-3 text-sm font-semibold text-muted hover:bg-surface">Done</button>
      </div> : null}
    </Card>

    <Card className="border-danger/30">
      <h3 className="font-semibold text-navy">Sign out of all devices</h3>
      <p className="mt-2 text-sm text-muted">This ends every active session, including this browser. You will be sent to the sign-in page.</p>
      <button type="button" onClick={() => void signOutEverywhere()} disabled={revokeAll.isPending} className="mt-4 min-h-10 rounded-lg border border-danger/40 px-4 py-2 text-sm font-semibold text-danger-strong hover:bg-danger/10 disabled:opacity-50">{revokeAll.isPending ? "Signing out…" : "Sign out of all devices"}</button>
    </Card>
  </SettingsFrame>;
}

function SessionRow({ session }: { session: AccountSession }) {
  return <li className="flex items-start gap-3 py-4"><MonitorSmartphone className="mt-0.5 h-5 w-5 shrink-0 text-brand" /><div><p className="font-semibold text-ink">{session.isCurrent ? "This browser · Current session" : "Other browser session"}</p><p className="mt-1 text-sm text-muted">Signed in {formatDate(session.createdAt)}</p><p className="text-sm text-muted">Expires {formatDate(session.expiresAt)}</p></div></li>;
}

function PasswordField({ name, label, autoComplete }: { name: string; label: string; autoComplete: string }) {
  const [visible, setVisible] = useState(false);
  return <div className="grid gap-1.5 text-sm font-semibold text-ink">
    <label htmlFor={name}>{label}</label>
    <span className="relative block">
      <input id={name} required name={name} type={visible ? "text" : "password"} autoComplete={autoComplete} minLength={name === "currentPassword" ? undefined : 8} maxLength={128} className="min-h-11 w-full rounded-lg border border-line bg-surface px-3 pr-12 font-normal" />
      <button type="button" onClick={() => setVisible((isVisible) => !isVisible)} aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`} aria-pressed={visible} className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-lg text-muted hover:bg-page hover:text-navy focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
        {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
      </button>
    </span>
  </div>;
}

function readApiMessage(error: unknown, fallback: string): string {
  const message = axios.isAxiosError(error) ? error.response?.data?.error?.message : null;
  return typeof message === "string" ? message : fallback;
}
