import type { ReactElement } from "react";
import { Check, Circle, Sparkles } from "lucide-react";
import { Link } from "react-router";
import { paths } from "../../app/paths";
import { Card } from "../../components/ui";
import type { OwnerProfile } from "../../types/profile";

interface ProfileCompletionCardProps {
  profile: OwnerProfile;
}

export function ProfileCompletionCard({
  profile,
}: ProfileCompletionCardProps): ReactElement {
  const items = [
    { label: "Add a profile photo", complete: Boolean(profile.avatarUrl), section: "basics" },
    { label: "Write a professional headline", complete: Boolean(profile.headline?.trim()), section: "basics" },
    { label: "Introduce yourself", complete: Boolean(profile.bio?.trim()), section: "basics" },
    { label: "List at least one skill", complete: profile.skills.length > 0, section: "skills" },
    { label: "Add work experience", complete: profile.experiences.length > 0, section: "experience" },
    { label: "Add education", complete: profile.education.length > 0, section: "education" },
    { label: "Showcase a project", complete: profile.projects.length > 0, section: "projects" },
  ];
  const completed = items.filter((item) => item.complete).length;
  const percentage = Math.round((completed / items.length) * 100);

  return (
    <Card padding="lg">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-navy">
            <Sparkles className="h-5 w-5 text-brand" aria-hidden="true" />
            <h2 className="text-lg font-semibold">Build a stronger profile</h2>
          </div>
          <p className="mt-1 text-sm text-muted">
            Add a few details so people can understand your experience and strengths.
          </p>
        </div>
        <p className="shrink-0 text-sm font-semibold text-navy">
          {completed} of {items.length} complete
        </p>
      </div>

      <div
        className="mt-4 h-2 overflow-hidden rounded-full bg-page"
        role="progressbar"
        aria-label="Profile completion"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percentage}
      >
        <div
          className="h-full rounded-full bg-brand transition-[width]"
          style={{ width: `${percentage}%` }}
        />
      </div>

      <ul className="mt-4 grid gap-2 sm:grid-cols-2" aria-label="Profile checklist">
        {items.map((item) => (
          <li key={item.label}>
            {item.complete ? (
              <span className="flex items-center gap-2 text-sm text-muted">
                <Check className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                {item.label}
              </span>
            ) : (
              <Link
                to={`${paths.editProfile}#${item.section}`}
                className="flex items-center gap-2 rounded text-sm text-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                <Circle className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                {item.label}
              </Link>
            )}
          </li>
        ))}
      </ul>

      {completed === items.length ? (
        <p className="mt-4 flex items-center gap-2 text-sm font-medium text-success">
          <Check className="h-4 w-4" aria-hidden="true" />
          Your profile is ready to share.
        </p>
      ) : null}
    </Card>
  );
}
