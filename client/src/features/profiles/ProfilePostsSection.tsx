import { useState } from "react";
import type { ReactElement } from "react";
import { ArrowDown, ArrowUp, MessageSquareText, Plus } from "lucide-react";
import { Card, EmptyState, ErrorMessage, Spinner } from "../../components/ui";
import { PostComposer } from "../posts/PostComposer";
import { PostCard } from "../posts/PostCard";
import { useProfilePosts } from "./profileQueries";

interface ProfilePostsSectionProps {
  userId: string;
  isOwner?: boolean;
}

export function ProfilePostsSection({ userId, isOwner = false }: ProfilePostsSectionProps): ReactElement {
  const query = useProfilePosts(userId);
  const [expanded, setExpanded] = useState(false);
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const posts = query.data?.pages.flatMap((page) => page.data) ?? [];
  const visiblePosts = expanded ? posts : posts.slice(0, 1);

  function handlePostPublished() {
    setIsComposerOpen(false);
    setExpanded(true);
    void query.refetch();
  }

  async function showAllPosts() {
    setExpanded(true);
    let hasMore = query.hasNextPage;
    while (hasMore) {
      const nextPage = await query.fetchNextPage();
      if (nextPage.isFetchNextPageError) break;
      hasMore = nextPage.hasNextPage;
    }
  }

  return <section aria-labelledby="profile-posts-heading" className="min-w-0 space-y-4">
    <Card><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><h2 id="profile-posts-heading" className="text-xl font-bold text-navy">Posts</h2><p className="mt-1 text-sm text-muted">{isOwner ? "Share updates from your profile to grow your audience." : "Pinned posts appear first, followed by posts shared with you."}</p></div>{isOwner ? <button type="button" onClick={() => setIsComposerOpen((open) => !open)} aria-expanded={isComposerOpen} aria-controls="profile-post-composer" className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy/90 sm:w-auto"><Plus className="h-4 w-4" aria-hidden="true" />{isComposerOpen ? "Close composer" : posts.length ? "Make another post" : "Make your first post"}</button> : <MessageSquareText className="hidden h-5 w-5 shrink-0 text-brand sm:block" aria-hidden="true" />}</div></Card>
    {isOwner ? <div id="profile-post-composer">{isComposerOpen ? <PostComposer onPostPublished={handlePostPublished} /> : null}</div> : null}
    {query.isPending ? <Card className="flex justify-center py-10"><Spinner label="Loading profile posts" /></Card> : null}
    {query.isError ? <ErrorMessage title="Couldn’t load posts" message="Please try again." onRetry={() => void query.refetch()} /> : null}
    {query.isSuccess && posts.length === 0 ? <Card><EmptyState icon={MessageSquareText} title={isOwner ? "Your first post starts here" : "No posts yet"} description={isOwner ? "Introduce yourself, share your work, or post an update to help people discover you." : "Posts this member shares will appear here."} action={isOwner ? <button type="button" onClick={() => setIsComposerOpen(true)} className="min-h-11 rounded-lg border border-brand px-4 py-2.5 text-sm font-semibold text-brand transition hover:bg-brand/5">Make your first post</button> : undefined} /></Card> : null}
    {visiblePosts.map((post) => <PostCard key={post.id} post={post} />)}
    {!expanded && (posts.length > 1 || query.hasNextPage) ? <div className="flex justify-center"><button type="button" onClick={() => void showAllPosts()} disabled={query.isFetchingNextPage} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-5 py-2.5 text-sm font-semibold text-navy hover:bg-page disabled:opacity-60">{query.isFetchingNextPage ? <Spinner label="Loading remaining posts" /> : <><ArrowDown className="h-4 w-4" />See more posts</>}</button></div> : null}
    {expanded && (posts.length > 1 || query.hasNextPage) ? <div className="flex flex-wrap justify-center gap-2">
      {query.hasNextPage ? <button type="button" onClick={() => void showAllPosts()} disabled={query.isFetchingNextPage} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-5 py-2.5 text-sm font-semibold text-navy hover:bg-page disabled:opacity-60">{query.isFetchingNextPage ? <Spinner label="Loading more posts" /> : <><ArrowDown className="h-4 w-4" />Load older posts</>}</button> : null}
      {posts.length > 1 ? <button type="button" onClick={() => setExpanded(false)} disabled={query.isFetchingNextPage} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-5 py-2.5 text-sm font-semibold text-navy hover:bg-page disabled:opacity-60"><ArrowUp className="h-4 w-4" />See less posts</button> : null}
    </div> : null}
    {query.isFetchNextPageError ? <p role="alert" className="text-center text-sm text-danger-strong">Couldn’t load more posts. Try again.</p> : null}
  </section>;
}
