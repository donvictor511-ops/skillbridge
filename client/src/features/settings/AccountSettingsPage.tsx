import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { CheckCircle2, CircleHelp, ExternalLink, Link2, Mail, UserRound } from "lucide-react";
import { paths } from "../../app/paths";
import { useCurrentUser } from "../auth/authQueries";
import { useMyProfile } from "../profiles/profileQueries";
import { Card } from "../../components/ui/Card";
import { Spinner } from "../../components/ui/Spinner";
import { SettingsFrame } from "./SettingsFrame";
import { getConnectedAccounts } from "./settingsService";

const providerNames: Record<string, string> = { google: "Google", github: "GitHub", linkedin: "LinkedIn" };

export function AccountSettingsPage({ embedded = false }: { embedded?: boolean }) {
  const user = useCurrentUser();
  const profile = useMyProfile();
  const accounts = useQuery({ queryKey: ["settings", "connected-accounts"], queryFn: getConnectedAccounts, retry: false });

  return <SettingsFrame section="account" embedded={embedded}>
    <Card>
      <h3 className="flex items-center gap-2 font-semibold text-navy"><Mail className="h-5 w-5 text-brand" />Email address</h3>
      {user.isPending ? <div className="mt-4"><Spinner label="Loading account details" /></div> : <p className="mt-3 break-all text-sm text-ink">{user.data?.email ?? "Could not load your email address."}</p>}
      <p className="mt-2 text-sm text-muted">Email changes will be available after SkillBridge adds an email verification step.</p>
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
