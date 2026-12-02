import type { ReactElement } from "react";
import { Globe, Lock, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ProfileVisibility, PublicProfile } from "../../types/profile";
import { AboutSection } from "./AboutSection";
import { BusinessSection } from "./BusinessSection";
import { EducationSection } from "./EducationSection";
import { ExperienceSection } from "./ExperienceSection";
import { ProfileHeader } from "./ProfileHeader";
import { ProfileConnectionActions } from "./ProfileConnectionActions";
import { ProjectsSection } from "./ProjectsSection";
import { SkillsSection } from "./SkillsSection";
import { ProfilePostsSection } from "./ProfilePostsSection";

interface VisibilityInfo {
  icon: LucideIcon;
  label: string;
  explanation: string;
}

const visibilityInfo: Record<ProfileVisibility, VisibilityInfo> = {
  public: {
    icon: Globe,
    label: "Public",
    explanation: "Anyone can see this profile, even without an account.",
  },
  members: {
    icon: Users,
    label: "Members only",
    explanation: "Only people who are logged in to SkillBridge can see this profile.",
  },
  private: {
    icon: Lock,
    label: "Private",
    explanation: "Only you can see this profile.",
  },
};

interface ProfileViewProps {
  profile: PublicProfile;
  owner?: { visibility: ProfileVisibility };
}

interface ProfileNavItem {
  id: string;
  label: string;
  visible: boolean;
}

export function ProfileView({ profile, owner }: ProfileViewProps): ReactElement {
  const isOwner = owner !== undefined;
  const visibility = owner ? visibilityInfo[owner.visibility] : null;
  const VisibilityIcon = visibility?.icon;
  const hasOverview = isOwner || Boolean(
    profile.bio || profile.interests.length || profile.spokenLanguages.length || profile.business,
  );
  const navItems: ProfileNavItem[] = [
    { id: "profile-overview", label: "Overview", visible: hasOverview },
    { id: "profile-work", label: "My Work", visible: isOwner || profile.projects.length > 0 },
    { id: "profile-experience", label: "Experience", visible: isOwner || profile.experiences.length > 0 },
    { id: "profile-skills", label: "Skills", visible: isOwner || profile.skills.length > 0 },
    { id: "profile-education", label: "Education", visible: isOwner || profile.education.length > 0 },
    { id: "profile-activity", label: "Activity", visible: true },
  ];

  return (
    <div className="space-y-5">
      {visibility && VisibilityIcon ? (
        <div className="flex items-start gap-3 rounded-xl border border-line bg-surface p-4 text-sm">
          <VisibilityIcon className="mt-0.5 h-5 w-5 shrink-0 text-navy" aria-hidden="true" />
          <div>
            <p className="font-semibold text-navy">This is your profile. Visibility: {visibility.label}</p>
            <p className="mt-0.5 text-muted">{visibility.explanation}</p>
          </div>
        </div>
      ) : null}

      <ProfileHeader profile={profile} />

      {!isOwner ? (
        <ProfileConnectionActions profileUserId={profile.userId} isFollowing={profile.isFollowing} />
      ) : null}

      <nav aria-label="Profile sections" className="sticky top-[3.75rem] z-30 -mx-1 overflow-x-auto rounded-xl border border-line bg-surface/95 p-1 shadow-sm backdrop-blur">
        <ul className="flex min-w-max gap-1">
          {navItems.filter(({ visible }) => visible).map(({ id, label }) => (
            <li key={id}>
              <a href={`#${id}`} className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-muted transition-colors hover:bg-page hover:text-navy focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {hasOverview ? <section id="profile-overview" aria-label="Profile overview" className="scroll-mt-28 space-y-5">
        <AboutSection bio={profile.bio} interests={profile.interests} isOwner={isOwner} />
        {profile.spokenLanguages.length ? <section className="rounded-2xl border border-line bg-surface p-5"><h2 className="text-lg font-semibold text-navy">Languages</h2><ul className="mt-3 flex flex-wrap gap-2">{profile.spokenLanguages.map((language) => <li key={language} className="rounded-full bg-brand/10 px-3 py-1.5 text-sm font-medium text-brand">{language}</li>)}</ul></section> : null}
        {profile.business ? <BusinessSection business={profile.business} /> : null}
      </section> : null}

      {(isOwner || profile.projects.length > 0) ? <div id="profile-work" className="scroll-mt-28">
        <ProjectsSection projects={profile.projects} isOwner={isOwner} profileUserId={profile.userId} canShare={!owner || owner.visibility !== "private"} />
      </div> : null}

      {(isOwner || profile.experiences.length > 0) ? <div id="profile-experience" className="scroll-mt-28">
        <ExperienceSection experiences={profile.experiences} isOwner={isOwner} />
      </div> : null}

      {(isOwner || profile.skills.length > 0) ? <div id="profile-skills" className="scroll-mt-28">
        <SkillsSection skills={profile.skills} isOwner={isOwner} />
      </div> : null}

      {(isOwner || profile.education.length > 0) ? <div id="profile-education" className="scroll-mt-28">
        <EducationSection education={profile.education} isOwner={isOwner} />
      </div> : null}

      <div id="profile-activity" className="scroll-mt-28">
        <ProfilePostsSection userId={profile.userId} isOwner={isOwner} />
      </div>
    </div>
  );
}
