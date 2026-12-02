import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Shield, UserRoundX } from "lucide-react";
import { Card } from "../../components/ui/Card";
import { Spinner } from "../../components/ui/Spinner";
import { useMyProfile } from "../profiles/profileQueries";
import { useUpdateProfile } from "../profiles/edit/profileEditMutations";
import { getBlockedAccounts, unblockAccount } from "./settingsService";
import { ComingSoon, SettingsFrame } from "./SettingsFrame";

const visibilityLabels = {
  public: "Public",
  members: "SkillBridge members",
  private: "Private",
} as const;

export function PrivacySafetySettingsPage({ embedded = false }: { embedded?: boolean }) {
  const profile = useMyProfile();
  const updateProfile = useUpdateProfile();
  const queryClient = useQueryClient();
  const blocked = useQuery({ queryKey: ["settings", "blocked-accounts"], queryFn: getBlockedAccounts, retry: false });
  const [message, setMessage] = useState<string | null>(null);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);

  async function save(patch: Parameters<typeof updateProfile.mutateAsync>[0], success: string) {
    setMessage(null);
    try { await updateProfile.mutateAsync(patch); setMessage(success); }
    catch { setMessage("Could not save this privacy setting. Please try again."); }
  }

  async function unblock(userId: string) {
    setUnblockingId(userId); setMessage(null);
    try {
      await unblockAccount(userId);
      await queryClient.invalidateQueries({ queryKey: ["settings", "blocked-accounts"] });
      setMessage("Account unblocked.");
    } catch { setMessage("Could not unblock this account. Please try again."); }
    finally { setUnblockingId(null); }
  }

  return <SettingsFrame section="privacy" embedded={embedded}>
    {message ? <p role="status" className="rounded-xl border border-brand/20 bg-brand/5 p-3 text-sm text-ink">{message}</p> : null}
    <Card>
      <h3 className="flex items-center gap-2 font-semibold text-navy"><Shield className="h-5 w-5 text-brand" />Profile visibility</h3>
      <p className="mt-2 text-sm text-muted">Choose who can view your SkillBridge profile.</p>
      {profile.isPending ? <div className="mt-4"><Spinner label="Loading privacy settings" /></div> : profile.isError || !profile.data ? <p role="alert" className="mt-3 text-sm text-danger-strong">Could not load your profile settings.</p> : <label className="mt-4 block max-w-md"><span className="sr-only">Profile visibility</span><select value={profile.data.visibility} disabled={updateProfile.isPending} onChange={(event) => void save({ visibility: event.target.value as keyof typeof visibilityLabels }, "Profile visibility updated.")} className="min-h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"><option value="public">Public — anyone can view</option><option value="members">Members — signed-in members can view</option><option value="private">Private — only you can view</option></select><span className="mt-2 block text-xs text-muted">Current setting: {visibilityLabels[profile.data.visibility]}</span></label>}
    </Card>

    <Card>
      <h3 className="font-semibold text-navy">Who can contact you</h3>
      {profile.data ? <div className="mt-2 divide-y divide-line">
        <PrivacyToggle label="Connection requests" description="Allow members to send you connection requests." checked={profile.data.connectionRequestsEnabled} disabled={updateProfile.isPending} onChange={(value) => void save({ connectionRequestsEnabled: value }, value ? "Connection requests are allowed." : "New connection requests are disabled.")} />
        <PrivacyToggle label="Messages from connections only" description="When enabled, only your existing connections can start a conversation with you." checked={profile.data.messagesFromConnectionsOnly} disabled={updateProfile.isPending} onChange={(value) => void save({ messagesFromConnectionsOnly: value }, value ? "Only connections can start conversations." : "Members may start conversations based on your profile visibility.")} />
        <PrivacyToggle label="Community invitations" description="Allow your connections to invite you to communities." checked={profile.data.allowCommunityInvites} disabled={updateProfile.isPending} onChange={(value) => void save({ allowCommunityInvites: value }, value ? "Community invitations are allowed." : "Community invitations are disabled.")} />
      </div> : <p className="mt-2 text-sm text-muted">Contact controls will appear after your profile loads.</p>}
    </Card>

    <Card>
      <h3 className="flex items-center gap-2 font-semibold text-navy"><UserRoundX className="h-5 w-5 text-brand" />Blocked accounts</h3>
      <p className="mt-2 text-sm text-muted">Unblock a member to allow them to view or contact you according to your privacy settings.</p>
      {blocked.isPending ? <div className="mt-4"><Spinner label="Loading blocked accounts" /></div> : blocked.isError ? <p role="alert" className="mt-3 text-sm text-danger-strong">Could not load blocked accounts.</p> : blocked.data?.length ? <ul className="mt-3 divide-y divide-line">{blocked.data.map((account) => <li key={account.userId} className="flex items-center justify-between gap-3 py-3"><span className="font-medium text-ink">{account.displayName}</span><button type="button" disabled={unblockingId !== null} onClick={() => void unblock(account.userId)} className="min-h-9 rounded-lg border border-line px-3 text-sm font-semibold text-ink hover:bg-page disabled:opacity-50">{unblockingId === account.userId ? "Unblocking…" : "Unblock"}</button></li>)}</ul> : <p className="mt-4 text-sm text-muted">You have not blocked any accounts.</p>}
    </Card>

    <Card>
      <h3 className="font-semibold text-navy">Activity and search visibility</h3>
      <ComingSoon>Controls for hiding activity and excluding your profile from search engines are not available yet.</ComingSoon>
    </Card>
  </SettingsFrame>;
}

function PrivacyToggle({ label, description, checked, disabled, onChange }: { label: string; description: string; checked: boolean; disabled: boolean; onChange: (value: boolean) => void }) {
  return <label className="flex items-center justify-between gap-4 py-4"><span><span className="block text-sm font-semibold text-ink">{label}</span><span className="mt-0.5 block text-sm text-muted">{description}</span></span><input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} className="h-5 w-5 shrink-0 accent-brand disabled:opacity-50" /></label>;
}
