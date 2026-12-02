import { useState } from "react";
import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, ShieldCheck, Volume2 } from "lucide-react";
import { Link } from "react-router";
import { profilePath } from "../../app/paths";
import { Avatar, Button, Card } from "../../components/ui";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { getBlockedProfileUsers, getMutedProfileUsers, setProfileUserMuted, unblockProfileUser } from "../../services/profileService";
import type { PrivacyListUser } from "../../services/profileService";
import { profileKeys } from "./profileQueries";
import { PostCard } from "../posts/PostCard";
import { useHiddenPosts } from "../posts/postsQueries";

export function PrivacySafetySettingsPage({ embedded = false }: { embedded?: boolean } = {}) {
  useDocumentTitle(embedded ? "Account settings | SkillBridge" : "Privacy and safety | SkillBridge");
  const queryClient = useQueryClient();
  const blocked = useQuery({ queryKey: [...profileKeys.safety, "blocked"], queryFn: getBlockedProfileUsers, retry: false });
  const muted = useQuery({ queryKey: [...profileKeys.safety, "muted"], queryFn: getMutedProfileUsers, retry: false });
  const action = useMutation({
    mutationFn: ({ userId, kind }: { userId: string; kind: "blocked" | "muted" }) => kind === "blocked" ? unblockProfileUser(userId) : setProfileUserMuted(userId, false),
    onSuccess: async (_data, { kind }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: profileKeys.safety }),
        queryClient.invalidateQueries({ queryKey: ["posts"] }),
        queryClient.invalidateQueries({ queryKey: ["discover"] }),
        queryClient.invalidateQueries({ queryKey: ["connections"] }),
        queryClient.invalidateQueries({ queryKey: ["search"] }),
      ]);
      setNotice(kind === "blocked" ? "User unblocked." : "User unmuted. Their posts can appear in your feed again.");
    },
  });
  const [notice, setNotice] = useState("");

  const content = <>
    {notice ? <p className="rounded-lg border border-success/30 bg-success/5 px-4 py-3 text-sm text-success" role="status">{notice}</p> : null}
    {action.isError ? <p className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger" role="alert">That change could not be saved. Please try again.</p> : null}
    <SafetyList title="Blocked people" description="Blocked people can’t view your profile, message you, or connect with you." icon={<Ban className="h-5 w-5 text-danger" />} query={blocked} empty="You haven’t blocked anyone." buttonLabel="Unblock" kind="blocked" pending={action.isPending} onAction={(userId, kind) => action.mutate({ userId, kind })} />
    <SafetyList title="Muted people" description="Muted people’s posts and reposts are hidden from your feed and post search. They aren’t notified when you mute or unmute them." icon={<Volume2 className="h-5 w-5 text-brand" />} query={muted} empty="You haven’t muted anyone." buttonLabel="Unmute" kind="muted" pending={action.isPending} onAction={(userId, kind) => action.mutate({ userId, kind })} />
    <HiddenPostsSection />
    <div className="flex items-center gap-2 text-xs text-muted"><ShieldCheck className="h-4 w-4" />Privacy changes apply across your SkillBridge account.</div>
  </>;
  if (embedded) return <section className="space-y-6"><header><h2 className="text-xl font-bold text-navy">Privacy and safety</h2><p className="mt-1 text-sm text-muted">Review people you’ve blocked or muted, and change those choices at any time.</p></header>{content}</section>;
  return <main className="min-h-screen bg-page px-4 py-8 sm:px-6"><div className="mx-auto max-w-3xl space-y-6"><header><p className="text-sm font-semibold uppercase tracking-wide text-brand">Your account</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-navy">Privacy and safety</h1><p className="mt-2 text-sm text-muted">Review people you’ve blocked or muted, and change those choices at any time.</p></header>{content}</div></main>;
}

function HiddenPostsSection() {
  const query = useHiddenPosts();
  const posts = query.data?.pages.flatMap((page) => page.data) ?? [];
  return <Card>
    <div><h2 className="font-semibold text-navy">Hidden posts</h2><p className="mt-1 text-sm text-muted">Posts you hide leave your feed. Restore one here to let it appear again.</p></div>
    {query.isPending ? <p className="mt-5 text-sm text-muted" aria-live="polite">Loading…</p>
      : query.isError ? <div className="mt-4 flex items-center gap-3 text-sm text-danger"><span>Couldn’t load hidden posts.</span><Button size="sm" variant="secondary" onClick={() => void query.refetch()}>Try again</Button></div>
        : posts.length ? <div className="mt-4 space-y-4">{posts.map((post) => <PostCard key={post.id} post={post} hiddenMode />)}</div>
          : <p className="mt-4 rounded-lg bg-page px-4 py-3 text-sm text-muted">You haven’t hidden any posts.</p>}
    {query.hasNextPage ? <div className="mt-4 text-center"><Button size="sm" variant="secondary" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>Load more hidden posts</Button></div> : null}
  </Card>;
}

function SafetyList({ title, description, icon, query, empty, buttonLabel, kind, pending, onAction }: {
  title: string;
  description: string;
  icon: ReactNode;
  query: UseQueryResult<PrivacyListUser[], Error>;
  empty: string;
  buttonLabel: string;
  kind: "blocked" | "muted";
  pending: boolean;
  onAction: (userId: string, kind: "blocked" | "muted") => void;
}) {
  return <Card><div className="flex items-start gap-3">{icon}<div><h2 className="font-semibold text-navy">{title}</h2><p className="mt-1 text-sm text-muted">{description}</p></div></div>
    {query.isPending ? <p className="mt-5 text-sm text-muted" aria-live="polite">Loading…</p>
      : query.isError ? <div className="mt-4 flex items-center gap-3 text-sm text-danger"><span>Couldn’t load this list.</span><Button size="sm" variant="secondary" onClick={() => void query.refetch()}>Try again</Button></div>
        : query.data.length ? <ul className="mt-4 divide-y divide-line">{query.data.map((person) => <li key={person.userId} className="flex flex-wrap items-center gap-3 py-3"><Link to={profilePath(person.userId)} className="flex min-w-0 flex-1 items-center gap-3"><Avatar name={person.displayName} src={person.avatarUrl ?? undefined} size="sm" /><span className="truncate text-sm font-medium text-ink hover:text-brand">{person.displayName}</span></Link><span className="text-xs text-muted">Added {new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(person.createdAt))}</span><Button size="sm" variant="secondary" disabled={pending} loading={pending} onClick={() => onAction(person.userId, kind)}>{buttonLabel}</Button></li>)}</ul>
          : <p className="mt-4 rounded-lg bg-page px-4 py-3 text-sm text-muted">{empty}</p>}
  </Card>;
}

