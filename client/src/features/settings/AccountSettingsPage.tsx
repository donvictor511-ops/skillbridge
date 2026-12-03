import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import axios from "axios";
import { CheckCircle2, CircleHelp, ExternalLink, Link2, Mail, Phone, UserRound } from "lucide-react";
import { paths } from "../../app/paths";
import { authKeys, useCurrentUser } from "../auth/authQueries";
import { useMyProfile } from "../profiles/profileQueries";
import { Card } from "../../components/ui/Card";
import { ErrorMessage } from "../../components/ui/ErrorMessage";
import { Spinner } from "../../components/ui/Spinner";
import { SettingsFrame } from "./SettingsFrame";
import {
  confirmEmailChange,
  confirmPhoneVerification,
  getConnectedAccounts,
  removeVerifiedPhone,
  requestEmailChange,
  requestPhoneVerification,
} from "./settingsService";

const providerNames: Record<string, string> = { google: "Google", github: "GitHub", linkedin: "LinkedIn" };

export function AccountSettingsPage({ embedded = false }: { embedded?: boolean }) {
  const user = useCurrentUser();
  const profile = useMyProfile();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const emailToken = searchParams.get("emailToken");
  const processedEmailToken = useRef<string | null>(null);
  const [emailMessage, setEmailMessage] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [confirmingEmail, setConfirmingEmail] = useState(false);
  const [requestingEmail, setRequestingEmail] = useState(false);
  const [pendingSmsEmailChange, setPendingSmsEmailChange] = useState<string | null>(null);

  const [phoneInput, setPhoneInput] = useState("");
  const [phoneCode, setPhoneCode] = useState("");
  const [pendingPhoneMasked, setPendingPhoneMasked] = useState<string | null>(null);
  const [phoneMessage, setPhoneMessage] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [removePassword, setRemovePassword] = useState("");

  const accounts = useQuery({ queryKey: ["settings", "connected-accounts"], queryFn: getConnectedAccounts, retry: false });

  useEffect(() => {
    if (!emailToken || processedEmailToken.current === emailToken) return;
    processedEmailToken.current = emailToken;
    setConfirmingEmail(true);
    setEmailMessage(null);
    setEmailError(null);
    void confirmEmailChange(emailToken)
      .then(async (result) => {
        await queryClient.invalidateQueries({ queryKey: authKeys.me });
        setEmailMessage(result.message);
      })
      .catch((error: unknown) => {
        setEmailError(readErrorMessage(error, "Could not verify this email link. Request a new one and try again."));
      })
      .finally(() => {
        setConfirmingEmail(false);
        setSearchParams((current) => {
          const next = new URLSearchParams(current);
          next.delete("emailToken");
          return next;
        }, { replace: true });
      });
  }, [emailToken, queryClient, setSearchParams]);

  async function submitEmailChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = String(new FormData(form).get("email") ?? "").trim().toLowerCase();
    setEmailMessage(null);
    setEmailError(null);
    setRequestingEmail(true);
    try {
      const result = await requestEmailChange(email);
      setEmailMessage(result.message);
      if (result.delivery === "sms") {
        setPendingSmsEmailChange(email);
      } else {
        setPendingSmsEmailChange(null);
        form.reset();
      }
    } catch (error) {
      setEmailError(readErrorMessage(error, "Could not start the email change. Please try again."));
    } finally {
      setRequestingEmail(false);
    }
  }

  async function submitEmailChangeSmsCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const code = String(new FormData(form).get("emailChangeCode") ?? "").trim();
    setEmailMessage(null);
    setEmailError(null);
    setConfirmingEmail(true);
    try {
      const result = await confirmEmailChange({ code });
      setPendingSmsEmailChange(null);
      await queryClient.invalidateQueries({ queryKey: authKeys.me });
      setEmailMessage(result.message);
      form.reset();
    } catch (error) {
      setEmailError(readErrorMessage(error, "Could not verify that SMS code. Check the code and try again."));
    } finally {
      setConfirmingEmail(false);
    }
  }

  async function submitPhoneRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPhoneMessage(null);
    setPhoneError(null);
    setPhoneBusy(true);
    try {
      const result = await requestPhoneVerification(phoneInput);
      setPendingPhoneMasked(result.maskedPhone);
      setPhoneCode("");
      setPhoneMessage(`A 6-digit SMS code was sent to ${result.maskedPhone}.`);
    } catch (error) {
      setPhoneError(readErrorMessage(error, "Could not send an SMS code to that number."));
    } finally {
      setPhoneBusy(false);
    }
  }

  async function submitPhoneConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPhoneMessage(null);
    setPhoneError(null);
    setPhoneBusy(true);
    try {
      const result = await confirmPhoneVerification(phoneCode.trim());
      setPendingPhoneMasked(null);
      setPhoneCode("");
      setPhoneInput("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: authKeys.me }),
        queryClient.invalidateQueries({ queryKey: ["settings", "two-factor"] }),
      ]);
      setPhoneMessage(`Phone number ${result.maskedPhone} is now verified for SMS security and password resets.`);
    } catch (error) {
      setPhoneError(readErrorMessage(error, "Could not verify that SMS code. Please try again."));
    } finally {
      setPhoneBusy(false);
    }
  }

  async function submitPhoneRemove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPhoneMessage(null);
    setPhoneError(null);
    setPhoneBusy(true);
    try {
      const result = await removeVerifiedPhone(removePassword);
      setRemovePassword("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: authKeys.me }),
        queryClient.invalidateQueries({ queryKey: ["settings", "two-factor"] }),
      ]);
      setPhoneMessage(result.message);
    } catch (error) {
      setPhoneError(readErrorMessage(error, "Could not remove your phone number. Check your password and try again."));
    } finally {
      setPhoneBusy(false);
    }
  }

  return <SettingsFrame section="account" embedded={embedded}>
    <Card>
      <h3 className="flex items-center gap-2 font-semibold text-navy"><Mail className="h-5 w-5 text-brand" />Email address</h3>
      {user.isPending ? <div className="mt-4"><Spinner label="Loading account details" /></div> : <p className="mt-3 break-all text-sm text-ink">{user.data?.email ?? "Could not load your email address."}</p>}
      <p className="mt-2 text-sm text-muted">Confirm with your verified phone via Twilio SMS (or by verification link when email delivery is configured). Your current email stays active until confirmed.</p>
      {confirmingEmail ? <p role="status" className="mt-3 text-sm text-muted">Verifying your new email address…</p> : null}
      {emailError ? <ErrorMessage className="mt-3" title="Could not update email" message={emailError} /> : null}
      {emailMessage ? <p role="status" className="mt-3 rounded-lg border border-success/30 bg-success/10 p-3 text-sm text-ink">{emailMessage}</p> : null}
      <form onSubmit={(event) => void submitEmailChange(event)} className="mt-4 grid gap-3 sm:max-w-lg">
        <label htmlFor="new-account-email" className="text-sm font-semibold text-ink">New email address</label>
        <input id="new-account-email" name="email" type="email" autoComplete="email" required maxLength={254} disabled={requestingEmail || confirmingEmail} className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-normal text-ink disabled:opacity-60" />
        <button type="submit" disabled={requestingEmail || confirmingEmail || user.isPending} className="min-h-10 justify-self-start rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50">{requestingEmail ? "Sending verification…" : "Send verification"}</button>
      </form>
      {pendingSmsEmailChange ? (
        <form onSubmit={(event) => void submitEmailChangeSmsCode(event)} className="mt-4 grid gap-3 rounded-xl border border-line bg-page p-4 sm:max-w-lg">
          <p className="text-sm text-ink">Confirm changing your email to <strong>{pendingSmsEmailChange}</strong> with the 6-digit SMS code.</p>
          <label htmlFor="email-change-sms-code" className="text-sm font-semibold text-ink">6-digit SMS code</label>
          <input id="email-change-sms-code" name="emailChangeCode" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-normal text-ink" />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={confirmingEmail} className="min-h-10 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50">Confirm email change</button>
            <button type="button" onClick={() => setPendingSmsEmailChange(null)} className="min-h-10 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink hover:bg-page">Cancel</button>
          </div>
        </form>
      ) : null}
    </Card>

    <Card>
      <h3 className="flex items-center gap-2 font-semibold text-navy"><Phone className="h-5 w-5 text-brand" />Phone number (Twilio SMS)</h3>
      <p className="mt-2 text-sm text-muted">Verify a mobile number to receive SMS two-factor codes, password resets, and email-change confirmations via Twilio. Use international format, for example <code className="rounded bg-page px-1.5 py-0.5">+2347071520394</code>.</p>
      {user.data?.phoneNumber ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold text-ink">{user.data.phoneNumber}</span>
          <span className="inline-flex items-center gap-1 text-success-strong"><CheckCircle2 className="h-4 w-4" />Verified</span>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted">No phone number verified yet.</p>
      )}
      {phoneError ? <ErrorMessage className="mt-3" title="Could not verify phone" message={phoneError} /> : null}
      {phoneMessage ? <p role="status" className="mt-3 rounded-lg border border-success/30 bg-success/10 p-3 text-sm text-ink">{phoneMessage}</p> : null}
      <form onSubmit={(event) => void submitPhoneRequest(event)} className="mt-4 grid gap-3 sm:max-w-lg">
        <label htmlFor="account-phone-number" className="text-sm font-semibold text-ink">{user.data?.phoneNumber ? "Update phone number" : "Phone number"}</label>
        <input id="account-phone-number" name="phoneNumber" type="tel" autoComplete="tel" placeholder="+2347071520394" required maxLength={24} value={phoneInput} onChange={(event) => setPhoneInput(event.target.value)} disabled={phoneBusy} className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-normal text-ink disabled:opacity-60" />
        <button type="submit" disabled={phoneBusy || user.isPending} className="min-h-10 justify-self-start rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50">{phoneBusy ? "Sending SMS…" : "Send verification SMS"}</button>
      </form>
      {pendingPhoneMasked ? (
        <form onSubmit={(event) => void submitPhoneConfirm(event)} className="mt-4 grid gap-3 rounded-xl border border-line bg-page p-4 sm:max-w-lg">
          <label htmlFor="phone-verify-code" className="text-sm font-semibold text-ink">Enter the 6-digit code sent to {pendingPhoneMasked}</label>
          <input id="phone-verify-code" name="phoneVerifyCode" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} value={phoneCode} onChange={(event) => setPhoneCode(event.target.value)} className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-normal text-ink" />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={phoneBusy} className="min-h-10 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50">Verify phone</button>
            <button type="button" onClick={() => setPendingPhoneMasked(null)} className="min-h-10 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink hover:bg-page">Cancel</button>
          </div>
        </form>
      ) : null}
      {user.data?.phoneNumber ? (
        <form onSubmit={(event) => void submitPhoneRemove(event)} className="mt-4 grid gap-3 border-t border-line pt-4 sm:max-w-lg">
          <label htmlFor="remove-phone-password" className="text-sm font-semibold text-ink">Current password to remove phone</label>
          <input id="remove-phone-password" type="password" autoComplete="current-password" required maxLength={128} value={removePassword} onChange={(event) => setRemovePassword(event.target.value)} className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-normal text-ink" />
          <button type="submit" disabled={phoneBusy} className="min-h-10 justify-self-start rounded-lg border border-danger/40 px-4 py-2 text-sm font-semibold text-danger-strong hover:bg-danger/10 disabled:opacity-50">Remove phone number</button>
        </form>
      ) : null}
    </Card>

    <Card>
      <h3 className="flex items-center gap-2 font-semibold text-navy"><UserRound className="h-5 w-5 text-brand" />Public profile name</h3>
      <p className="mt-2 text-sm text-muted">Your public name is shown on your profile and posts. Update it in your profile editor.</p>
      {profile.data ? <p className="mt-3 text-sm font-medium text-ink">Current name: {profile.data.displayName}</p> : null}
      <Link to={paths.editProfile} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover"><UserRound className="h-4 w-4" />Edit public profile</Link>
      <p className="mt-3 text-xs text-muted">SkillBridge does not currently have a separate username or profile handle.</p>
    </Card>

    <Card>
      <h3 className="flex items-center gap-2 font-semibold text-navy"><Link2 className="h-5 w-5 text-brand" />Connected sign-in accounts</h3>
      <p className="mt-2 text-sm text-muted">Providers listed here can be used to sign in to this account.</p>
      {accounts.isPending ? <div className="mt-4"><Spinner label="Loading connected accounts" /></div> : accounts.isError ? <p role="alert" className="mt-3 text-sm text-danger-strong">Could not load connected accounts. Refresh and try again.</p> : accounts.data?.length ? <ul className="mt-3 divide-y divide-line">{accounts.data.map((account) => <li key={account.provider} className="flex items-center justify-between gap-3 py-3"><span className="font-medium text-ink">{providerNames[account.provider] ?? account.provider}</span><span className="inline-flex items-center gap-1.5 text-sm text-success-strong"><CheckCircle2 className="h-4 w-4" />Connected</span></li>)}</ul> : <p className="mt-3 text-sm text-muted">No Google, GitHub, or LinkedIn sign-in account is connected.</p>}
      <p className="mt-3 rounded-xl border border-dashed border-line bg-page p-3 text-sm text-muted">Linking and unlinking providers will be available after account-link verification is added.</p>
    </Card>

    <Card className="border-amber-500/30">
      <h3 className="flex items-center gap-2 font-semibold text-navy"><CircleHelp className="h-5 w-5 text-amber-600" />Account changes</h3>
      <p className="mt-2 text-sm text-muted">Changing your password is available in Security &amp; sessions. Account deactivation is listed in Data &amp; account management.</p>
      <Link to={paths.settingsSecurity} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">Go to security settings <ExternalLink className="h-3.5 w-3.5" /></Link>
    </Card>
  </SettingsFrame>;
}

function readErrorMessage(error: unknown, fallback: string): string {
  const message = axios.isAxiosError(error) ? error.response?.data?.error?.message : null;
  return typeof message === "string" ? message : fallback;
}
