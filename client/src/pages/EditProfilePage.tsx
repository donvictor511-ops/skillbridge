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
            <div id="basics" className="scroll-mt-24"><BasicsForm profile={profileQuery.data} /></div>
            <ProfilePreferencesForm profile={profileQuery.data} />
            <div id="skills" className="scroll-mt-24"><SkillsEditor profile={profileQuery.data} /></div>
            <div id="experience" className="scroll-mt-24"><ExperienceManager experiences={profileQuery.data.experiences} /></div>
            <div id="education" className="scroll-mt-24"><EducationManager education={profileQuery.data.education} /></div>
            <div id="projects" className="scroll-mt-24">
              <ProjectsManager
                projects={profileQuery.data.projects}
                skills={profileQuery.data.skills}
              />
            </div>
            {profileQuery.data.accountTypes.includes("client") ? (
              <BusinessForm business={profileQuery.data.business} />
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
