import type { Capability } from "./onboarding";

export type ProfileVisibility = "public" | "members" | "private";
export type AvailabilityStatus = "available" | "selectively_available" | "not_available";
export type WorkSampleType = "project" | "design" | "writing" | "marketing_campaign" | "product" | "service" | "video_media" | "case_study" | "achievement" | "other";

export interface ProfileSkill {
  id: string;
  name: string;
  // How many portfolio projects use this skill (the "proof").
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

// What the OWNER gets: everything public, plus the private parts.
export interface OwnerProfile extends PublicProfile {
  visibility: ProfileVisibility;
  connectionRequestsEnabled: boolean;
  messagesFromConnectionsOnly: boolean;
  goals: string[];
  allowCommunityInvites: boolean;
  createdAt: string;
  updatedAt: string;
}
