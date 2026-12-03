import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import axios from "axios";
import { CheckCircle2, CircleHelp, ExternalLink, Link2, Mail, UserRound } from "lucide-react";
import { paths } from "../../app/paths";
import { authKeys, useCurrentUser } from "../auth/authQueries";
import { useMyProfile } from "../profiles/profileQueries";
import { Card } from "../../components/ui/Card";
import { Spinner } from "../../components/ui/Spinner";
import { SettingsFrame } from "./SettingsFrame";
import { confirmEmailChange, getConnectedAccounts, requestEmailChange } from "./settingsService";

const providerNames: Record<string, string> = { google: "Google", github: "GitHub", linkedin: "LinkedIn" };

export function AccountSettingsPage({ embedded = false }: { embedded?: boolean }) {
  const user = useCurrentUser();
  const profile = useMyProfile();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const emailToken = searchParams.get("emailToken");
  const processedEmailToken = useRef<string | null>(null);
  const [emailMessage, setEmailMessage] = useState<string | null>(null);
  const [confirmingEmail, setConfirmingEmail] = useState(false);
  const [requestingEmail, setRequestingEmail] = useState(false);
  const accounts = useQuery({ queryKey: ["settings", "connected-accounts"], queryFn: getConnectedAccounts, retry: false });

  useEffect(() => {
    if (!emailToken || processedEmailToken.current === emailToken) return;
    processedEmailToken.current = emailToken;
    setConfirmingEmail(true);
    setEmailMessage(null);
    void confirmEmailChange(emailToken)
      .then(async (result) => {
        await queryClient.invalidateQueries({ queryKey: authKeys.me });
        setEmailMessage(result.message);
      })
      .catch((error: unknown) => {
        const message = axios.isAxiosError(error) ? error.response?.data?.error?.message : null;
        setEmailMessage(typeof message === "string" ? message : "Could not verify this email link. Request a new one and try again.");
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
    setRequestingEmail(true);
    try {
      await requestEmailChange(email);
      setEmailMessage(`A verification link was sent to ${email}. Your current email stays active until you confirm the change.`);
      form.reset();
    } catch (error) {
      const message = axios.isAxiosError(error) ? error.response?.data?.error?.message : null;
      setEmailMessage(typeof message === "string" ? message : "Could not send the verification email. Please try again.");
    } finally {
      setRequestingEmail(false);
    }
  }

  return <SettingsFrame section="account" embedded={embedded}>
    <Card>
      <h3 className="flex items-center gap-2 font-semibold text-navy"><Mail className="h-5 w-5 text-brand" />Email address</h3>
      {user.isPending ? <div className="mt-4"><Spinner label="Loading account details" /></div> : <p className="mt-3 break-all text-sm text-ink">{user.data?.email ?? "Could not load your email address."}</p>}
      <p className="mt-2 text-sm text-muted">A verification link will be sent to the new address. Your current email stays active until the link is confirmed.</p>
      {confirmingEmail ? <p role="status" className="mt-3 text-sm text-muted">Verifying your new email address…</p> : null}
      {emailMessage ? <p role="status" className="mt-3 rounded-lg border border-brand/20 bg-brand/5 p-3 text-sm text-ink">{emailMessage}</p> : null}
      <form onSubmit={(event) => void submitEmailChange(event)} className="mt-4 grid gap-3 sm:max-w-lg">
        <label htmlFor="new-account-email" className="text-sm font-semibold text-ink">New email address</label>
        <input id="new-account-email" name="email" type="email" autoComplete="email" required maxLength={254} disabled={requestingEmail || confirmingEmail} className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-normal text-ink disabled:opacity-60" />
        <button type="submit" disabled={requestingEmail || confirmingEmail || user.isPending} className="min-h-10 justify-self-start rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50">{requestingEmail ? "Sending verification…" : "Send verification link"}</button>
      </form>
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
