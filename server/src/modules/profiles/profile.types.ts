import type { Capability } from "../onboarding/onboarding.options";
import type { AvailabilityStatus, ProfileVisibility, WorkSampleType } from "./profile.options";

// These types describe EXACTLY what the API sends. A field that is not listed
// here cannot be sent by accident.

export interface ProfileSkill {
  id: string;
  name: string;
  // How many of this person's portfolio projects use the skill.
  // This is the "proof" behind the skill.
  projectCount: number;
}

export interface ProfileExperience {
  id: string;
  title: string;
  company: string;
  location: string | null;
  startDate: string; // YYYY-MM-DD
  endDate: string | null; // null means "current"
  description: string | null;
}

export interface ProfileEducation {
  id: string;
  school: string;
  degree: string | null;
  fieldOfStudy: string | null;
  startYear: number | null;
  endYear: number | null;
  description: string | null;
}

export interface ProfileProjectSkill {
  id: string;
  name: string;
}

export interface ProfileProject {
  id: string;
  title: string;
  description: string;
  workType: WorkSampleType;
  professionalField: string | null;
  role: string | null;
  completedAt: string | null;
  outcome: string | null;
  projectUrl: string | null;
  repositoryUrl: string | null;
  imageUrl: string | null;
  visibility: ProfileVisibility;
  isFeatured: boolean;
  featuredOrder: number;
  skills: ProfileProjectSkill[];
}

export interface ProfileBusiness {
  companyName: string;
  websiteUrl: string | null;
  industry: string | null;
  sizeRange: string | null;
  about: string | null;
}

// What OTHER people may see.
// Never included: email, goals, visibility setting, timestamps.
export interface PublicProfile {
  userId: string;
  joinedAt: string;
  connectionCount: number;
  followerCount: number;
  followingCount: number;
  isFollowing: boolean;
  isMutedByViewer: boolean;
  displayName: string;
  headline: string | null;
  location: string | null;
  availabilityStatus: AvailabilityStatus | null;
  bio: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  accountTypes: Capability[];
  interests: string[];
  spokenLanguages: string[];
  skills: ProfileSkill[];
  experiences: ProfileExperience[];
  education: ProfileEducation[];
  projects: ProfileProject[];
  business: ProfileBusiness | null;
}

// What the OWNER sees: everything public, plus the private parts.
export interface OwnerProfile extends PublicProfile {
  visibility: ProfileVisibility;
  connectionRequestsEnabled: boolean;
  messagesFromConnectionsOnly: boolean;
  goals: string[];
  allowCommunityInvites: boolean;
  createdAt: string;
  updatedAt: string;
}
