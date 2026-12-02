import { useState } from "react";
import type { ReactElement } from "react";
import { ArrowRight, Check, Circle, Sparkles } from "lucide-react";
import { Link } from "react-router";
import { paths } from "../../app/paths";
import { Card } from "../../components/ui";
import type { OwnerProfile } from "../../types/profile";

interface ProfileCompletionCardProps {
  profile: OwnerProfile;
  compact?: boolean;
}

export function ProfileCompletionCard({ profile, compact = false }: ProfileCompletionCardProps): ReactElement {
  const [showSuggestions, setShowSuggestions] = useState(true);
  const criteria = [
    { label: "Add a profile photo", complete: Boolean(profile.avatarUrl), weight: 5, section: "basics" },
    { label: "Add a cover image", complete: Boolean(profile.coverUrl), weight: 3, section: "basics" },
    { label: "Write a professional headline", complete: Boolean(profile.headline?.trim()), weight: 8, section: "basics" },
    { label: "Introduce yourself", complete: Boolean(profile.bio?.trim()), weight: 10, section: "basics" },
    { label: "Choose a professional or business focus", complete: profile.accountTypes.length > 0, weight: 8, section: "basics" },
    { label: "List your skills", complete: profile.skills.length > 0, weight: 12, section: "skills" },
    { label: "Show work that demonstrates your skills", complete: profile.projects.length > 0, weight: 25, section: "projects" },
    { label: "Add work experience", complete: profile.experiences.length > 0, weight: 10, section: "experience" },
    { label: "Add education or training", complete: profile.education.length > 0, weight: 5, section: "education" },
    { label: "Add your location", complete: Boolean(profile.location?.trim()), weight: 5, section: "basics" },
    { label: "Set your availability", complete: profile.availabilityStatus !== null, weight: 5, section: "basics" },
    { label: "Add a relevant work or business link", complete: profile.projects.some((project) => Boolean(project.projectUrl)) || Boolean(profile.business?.websiteUrl), weight: 4, section: "projects" },
  ];
  const totalWeight = criteria.reduce((sum, item) => sum + item.weight, 0);
  const completedWeight = criteria.reduce((sum, item) => sum + (item.complete ? item.weight : 0), 0);
  const percentage = Math.round((completedWeight / totalWeight) * 100);
  const completed = criteria.filter(({ complete }) => complete).length;

  if (compact) {
    return (
      <Card>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-navy">Profile completion</h2>
            <p className="mt-1 text-sm text-muted">Make your profile more useful to other members.</p>
          </div>
          <p className="shrink-0 text-sm font-semibold text-navy">{percentage}%</p>
        </div>
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-page" role="progressbar" aria-label="Professional profile completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage}>
          <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${percentage}%` }} />
        </div>
        <p className="mt-3 text-sm text-muted">{completed} of {criteria.length} profile details completed.</p>
        <Link to={paths.editProfile} className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand hover:text-brand-hover">
          Improve your profile
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </Card>
    );
  }

  return (
    <Card padding="lg">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-navy">
            <Sparkles className="h-5 w-5 text-brand" aria-hidden="true" />
            <h2 className="text-lg font-semibold">Professional profile progress</h2>
          </div>
          <p className="mt-1 text-sm text-muted">A helpful checklist, not a measure of your ability.</p>
        </div>
        <p className="shrink-0 text-sm font-semibold text-navy">{percentage}% complete</p>
      </div>

      <div className="mt-4 h-2 overflow-hidden rounded-full bg-page" role="progressbar" aria-label="Professional profile completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage}>
        <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${percentage}%` }} />
      </div>

      {!showSuggestions ? <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-muted">{completed} of {criteria.length} profile sections have useful details.</p><button type="button" onClick={() => setShowSuggestions(true)} className="rounded text-sm font-semibold text-brand hover:underline">Show suggestions</button></div> : <>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2" aria-label="Profile improvement suggestions">
          {criteria.map((item) => (
            <li key={item.label}>
              {item.complete ? <span className="flex items-center gap-2 text-sm text-muted"><Check className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />{item.label}</span> : <Link to={`${paths.editProfile}#${item.section}`} className="flex items-center gap-2 rounded text-sm text-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"><Circle className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />{item.label}</Link>}
            </li>
          ))}
        </ul>
        {completed === criteria.length ? <p className="mt-4 flex items-center gap-2 text-sm font-medium text-success"><Check className="h-4 w-4" aria-hidden="true" />Your profile is ready to share.</p> : null}
        <div className="mt-3 flex justify-end"><button type="button" onClick={() => setShowSuggestions(false)} className="rounded text-xs font-semibold text-muted hover:text-navy hover:underline">Hide suggestions</button></div>
      </>}
    </Card>
  );
}
