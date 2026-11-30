import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Link } from "react-router";
import { profilePath } from "../../app/paths";
import { Avatar, Button } from "../../components/ui";
import { useProfileFollows } from "./profileQueries";

export function ProfileFollowListDialog({ userId, direction, onClose }: {
  userId: string;
  direction: "followers" | "following";
  onClose: () => void;
}) {
  const query = useProfileFollows(userId, direction);
  const closeRef = useRef<HTMLButtonElement>(null);
  const people = query.data?.pages.flatMap((page) => page.data) ?? [];
  const title = direction === "followers" ? "Followers" : "Following";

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
      <section role="dialog" aria-modal="true" aria-labelledby="profile-follow-list-title" className="flex max-h-[min(80vh,42rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 id="profile-follow-list-title" className="text-lg font-semibold text-navy">{title}</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={`Close ${title.toLowerCase()}`} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-page hover:text-navy"><X className="h-5 w-5" /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {query.isPending ? <p className="py-8 text-center text-sm text-muted" aria-live="polite">Loading {title.toLowerCase()}…</p>
            : query.isError ? <div className="py-6 text-center"><p className="text-sm text-danger-strong">Couldn’t load this list.</p><Button size="sm" variant="secondary" className="mt-3" onClick={() => void query.refetch()}>Try again</Button></div>
              : people.length ? <ul className="divide-y divide-line">{people.map((person) => <li key={person.userId}><Link to={profilePath(person.userId)} onClick={onClose} className="flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-page"><Avatar name={person.displayName} src={person.avatarUrl ?? undefined} size="md" /><span className="min-w-0"><span className="block truncate text-sm font-semibold text-ink">{person.displayName}</span>{person.headline ? <span className="mt-0.5 block truncate text-xs text-muted">{person.headline}</span> : null}</span></Link></li>)}</ul>
                : <p className="rounded-xl bg-page px-4 py-6 text-center text-sm text-muted">No {title.toLowerCase()} to show yet.</p>}
          {query.hasNextPage ? <div className="pt-3 text-center"><Button size="sm" variant="secondary" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>Load more</Button></div> : null}
        </div>
      </section>
    </div>, document.body,
  );
}
