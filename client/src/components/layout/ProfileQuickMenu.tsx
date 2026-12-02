import { useEffect, useRef, useState } from "react";
import { ChevronDown, Pencil, UserRound } from "lucide-react";
import { Link } from "react-router";
import { paths } from "../../app/paths";
import { Avatar } from "../ui/Avatar";
import { useMyProfile } from "../../features/profiles/profileQueries";

export function ProfileQuickMenu({ enabled }: { enabled: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const profileQuery = useMyProfile(enabled);
  const profile = profileQuery.data;

  useEffect(() => {
    if (!isOpen) return;

    function closeOnOutsideClick(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      buttonRef.current?.focus();
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  if (!enabled) return null;

  const displayName = profile?.displayName ?? "Your profile";

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Open profile shortcuts"
        aria-expanded={isOpen}
        aria-haspopup="true"
        onClick={() => setIsOpen((open) => !open)}
        className="inline-flex min-h-10 items-center gap-1 rounded-full p-0.5 pr-1 text-muted transition hover:bg-page hover:text-navy focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <Avatar
          name={displayName}
          src={profile?.avatarUrl}
          size="sm"
          className="ring-2 ring-surface"
        />
        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {isOpen ? (
        <div className="absolute left-0 top-full z-50 mt-2 w-56 rounded-2xl border border-line bg-surface p-2 shadow-card">
          <div className="border-b border-line px-3 pb-3 pt-2">
            <p className="truncate text-sm font-semibold text-navy">{displayName}</p>
            {profile?.headline ? <p className="mt-0.5 truncate text-xs text-muted">{profile.headline}</p> : null}
          </div>
          <Link
            to={paths.myProfile}
            onClick={() => setIsOpen(false)}
            className="mt-1 flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-ink hover:bg-page"
          >
            <UserRound className="h-4 w-4 text-brand" aria-hidden="true" />
            View profile
          </Link>
          <Link
            to={paths.editProfile}
            onClick={() => setIsOpen(false)}
            className="flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-ink hover:bg-page"
          >
            <Pencil className="h-4 w-4 text-brand" aria-hidden="true" />
            Profile settings
          </Link>
        </div>
      ) : null}
    </div>
  );
}
