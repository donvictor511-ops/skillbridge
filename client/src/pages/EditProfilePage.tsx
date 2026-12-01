import type { ReactElement } from "react";
import { Link } from "react-router";
import { useEffect } from "react";
import { useLocation } from "react-router";
import { paths } from "../app/paths";
import { ErrorMessage, getButtonClasses } from "../components/ui";
import { BasicsForm } from "../features/profiles/edit/BasicsForm";
import { BusinessForm } from "../features/profiles/edit/BusinessForm";
import { EducationManager } from "../features/profiles/edit/EducationManager";
import { ExperienceManager } from "../features/profiles/edit/ExperienceManager";
import { ProjectsManager } from "../features/profiles/edit/ProjectsManager";
import { SkillsEditor } from "../features/profiles/edit/SkillsEditor";
import { ProfilePreferencesForm } from "../features/profiles/edit/ProfilePreferencesForm";
import { useMyProfile } from "../features/profiles/profileQueries";
import { ProfileSkeleton } from "../features/profiles/ProfileStates";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function EditProfilePage(): ReactElement {
  const profileQuery = useMyProfile();
  const location = useLocation();

  useEffect(() => {
    const sectionId = location.hash.slice(1);
    if (!sectionId || !profileQuery.data) return;
    document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [location.hash, profileQuery.data]);

  useDocumentTitle("Edit profile | SkillBridge");

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy sm:text-3xl">
            Edit profile
          </h1>
          <p className="mt-2 text-sm text-muted">
            Each section saves on its own. Nothing changes until you press Save.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            to={paths.previewProfile}
            className={getButtonClasses({
              variant: "secondary",
              size: "md",
              fullWidth: false,
            })}
          >
            Preview as visitor
          </Link>
          <Link
            to={paths.myProfile}
            className={getButtonClasses({
              variant: "secondary",
              size: "md",
              fullWidth: false,
            })}
          >
            Back to profile
          </Link>
        </div>
      </div>

      <div className="mt-6">
        {profileQuery.isPending ? <ProfileSkeleton /> : null}

        {profileQuery.isError ? (
          <ErrorMessage
            title="Could not load your profile"
            message="Check your connection and try again."
            onRetry={() => {
              void profileQuery.refetch();
            }}
          />
        ) : null}

        {profileQuery.data ? (
          <div className="space-y-6">
            <nav aria-label="Profile editor sections" className="sticky top-[3.75rem] z-30 -mx-1 overflow-x-auto rounded-xl border border-line bg-surface/95 p-1 shadow-sm backdrop-blur">
              <ul className="flex min-w-max gap-1">
                {[{ id: "basics", label: "Basics" }, { id: "skills", label: "Skills" }, { id: "projects", label: "My Work" }, { id: "experience", label: "Experience" }, { id: "education", label: "Education" }, ...(profileQuery.data.accountTypes.includes("client") ? [{ id: "business-details", label: "Business" }] : [])].map(({ id, label }) => <li key={id}><a href={`#${id}`} className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-muted transition-colors hover:bg-page hover:text-navy focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">{label}</a></li>)}
              </ul>
            </nav>
            <div id="basics" className="scroll-mt-24"><BasicsForm profile={profileQuery.data} /></div>
            <ProfilePreferencesForm profile={profileQuery.data} />
            <div id="skills" className="scroll-mt-24"><SkillsEditor profile={profileQuery.data} /></div>
            <div id="projects" className="scroll-mt-24">
              <ProjectsManager
                projects={profileQuery.data.projects}
                skills={profileQuery.data.skills}
              />
            </div>
            <div id="experience" className="scroll-mt-24"><ExperienceManager experiences={profileQuery.data.experiences} /></div>
            <div id="education" className="scroll-mt-24"><EducationManager education={profileQuery.data.education} /></div>
            {profileQuery.data.accountTypes.includes("client") ? (
              <div id="business-details" className="scroll-mt-24"><BusinessForm business={profileQuery.data.business} /></div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
