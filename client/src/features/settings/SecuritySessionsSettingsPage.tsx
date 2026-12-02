import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router";
import axios from "axios";
import { Eye, EyeOff, KeyRound, MonitorSmartphone, ShieldCheck } from "lucide-react";
import { paths } from "../../app/paths";
import { authKeys } from "../auth/authQueries";
import { profileRootKey } from "../../lib/queryKeys";
import { Card } from "../../components/ui/Card";
import { Spinner } from "../../components/ui/Spinner";
import { changePassword, getAccountSessions, signOutAllSessions, signOutOtherSessions } from "./settingsService";
import { ComingSoon, SettingsFrame } from "./SettingsFrame";
import type { AccountSession } from "./settingsService";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function SecuritySessionsSettingsPage({ embedded = false }: { embedded?: boolean }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const sessions = useQuery({ queryKey: ["settings", "sessions"], queryFn: getAccountSessions, retry: false });
  const revokeOthers = useMutation({ mutationFn: signOutOtherSessions, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settings", "sessions"] }) });
  const revokeAll = useMutation({ mutationFn: signOutAllSessions, onSuccess: () => {
    queryClient.setQueryData(authKeys.me, null);
    queryClient.removeQueries({ queryKey: profileRootKey });
    queryClient.removeQueries({ queryKey: ["settings"] });
    navigate(paths.login, { replace: true });
  } });
  const passwordMutation = useMutation({ mutationFn: changePassword, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settings", "sessions"] }) });
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setPasswordMessage(null);
    const form = new FormData(formElement);
    const currentPassword = String(form.get("currentPassword") ?? "");
    const newPassword = String(form.get("newPassword") ?? "");
    const confirmPassword = String(form.get("confirmPassword") ?? "");
    if (newPassword !== confirmPassword) { setPasswordMessage("The new passwords do not match."); return; }
    if (newPassword.length < 8) { setPasswordMessage("Your new password must be at least 8 characters."); return; }
    try {
      const result = await passwordMutation.mutateAsync({ currentPassword, newPassword });
      setPasswordMessage(`Password updated. ${result.signedOutSessions} other session${result.signedOutSessions === 1 ? " was" : "s were"} signed out.`);
      formElement.reset();
    } catch (error) {
      const apiMessage = axios.isAxiosError(error) ? error.response?.data?.error?.message : null;
      setPasswordMessage(typeof apiMessage === "string" ? apiMessage : "Could not change your password. Check your current password and try again.");
    }
  }

  async function signOutOthers() {
    if (!window.confirm("Sign out every other active SkillBridge session? This browser will stay signed in.")) return;
    setSessionMessage(null);
    try {
      const count = await revokeOthers.mutateAsync();
      setSessionMessage(`${count} other session${count === 1 ? " was" : "s were"} signed out.`);
    } catch { setSessionMessage("Could not sign out other sessions. Please try again."); }
  }

  async function signOutEverywhere() {
    if (!window.confirm("Sign out of SkillBridge on all devices, including this browser? You will need to sign in again.")) return;
    try { await revokeAll.mutateAsync(); }
    catch { setSessionMessage("Could not sign out all devices. Please try again."); }
  }

  return <SettingsFrame section="security" embedded={embedded}>
    {sessionMessage ? <p role="status" className="rounded-xl border border-brand/20 bg-brand/5 p-3 text-sm text-ink">{sessionMessage}</p> : null}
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
        {passwordMessage ? <p role="status" className="text-sm text-ink">{passwordMessage}</p> : null}
        <button type="submit" disabled={passwordMutation.isPending} className="min-h-10 justify-self-start rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50">{passwordMutation.isPending ? "Updating…" : "Update password"}</button>
      </form>
    </Card>

    <Card>
      <h3 className="flex items-center gap-2 font-semibold text-navy"><ShieldCheck className="h-5 w-5 text-brand" />Two-factor authentication</h3>
      <ComingSoon>Two-factor authentication and detailed login history are not available yet.</ComingSoon>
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
