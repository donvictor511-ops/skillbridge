import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Heart, ThumbsUp, X } from "lucide-react";
import { Link } from "react-router";
import { profilePath } from "../../app/paths";
import { Avatar, Button, Spinner } from "../../components/ui";
import { getPostReactions } from "./postsService";
import type { PostReaction, PostReactionPage } from "./posts.types";

const reactionDetails: Record<PostReaction, { emoji: string; verb: string }> = {
  like: { emoji: "👍", verb: "liked" },
  love: { emoji: "❤️", verb: "loved" },
  celebrate: { emoji: "🎉", verb: "celebrated" },
  support: { emoji: "🤝", verb: "supported" },
  insightful: { emoji: "💡", verb: "found this insightful" },
};

function dateTime(value: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function PostReactionsDialog({ postId, onClose }: { postId: string; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const query = useInfiniteQuery({
    queryKey: ["posts", "reactions", postId],
    queryFn: ({ pageParam }) => getPostReactions(postId, pageParam),
    initialPageParam: 1,
    getNextPageParam: (lastPage: PostReactionPage) => lastPage.nextPage ?? undefined,
    retry: false,
  });
  const people = query.data?.pages.flatMap((page) => page.data) ?? [];

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="post-reactions-title" className="flex max-h-[min(80vh,42rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex items-center gap-2"><Heart className="h-5 w-5 text-brand" aria-hidden="true" /><h2 id="post-reactions-title" className="text-lg font-semibold text-navy">People who reacted</h2></div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close reactions" className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-page hover:text-navy"><X className="h-5 w-5" /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {query.isPending ? <div className="flex justify-center py-8"><Spinner label="Loading reactions" /></div>
            : query.isError ? <div className="py-6 text-center"><p className="text-sm text-danger-strong">Couldn’t load reactions.</p><Button size="sm" variant="secondary" className="mt-3" onClick={() => void query.refetch()}>Try again</Button></div>
              : people.length ? <ul className="divide-y divide-line">{people.map((person) => {
                const reaction = reactionDetails[person.reactionType];
                return <li key={person.userId}>
                  <Link to={profilePath(person.userId)} onClick={onClose} className="flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-page">
                    <span className="relative shrink-0"><Avatar name={person.displayName} src={person.avatarUrl ?? undefined} size="md" /><span aria-label={reaction.verb} title={reaction.verb} className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full border-2 border-surface bg-surface text-sm">{reaction.emoji}</span></span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-ink">{person.displayName}</span>{person.headline ? <span className="mt-0.5 block truncate text-xs text-muted">{person.headline}</span> : null}<span className="mt-1 block text-xs text-muted"><span className="capitalize">{reaction.verb}</span> · {dateTime(person.createdAt)}</span></span>
                  </Link>
                </li>;
              })}</ul>
                : <p className="rounded-xl bg-page px-4 py-6 text-center text-sm text-muted">No reactions to show yet.</p>}
          {query.hasNextPage ? <div className="pt-3 text-center"><Button size="sm" variant="secondary" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}><ThumbsUp className="mr-2 h-4 w-4" />Load more</Button></div> : null}
        </div>
      </section>
    </div>, document.body,
  );
}
