// What we send when saving projects and company details. They match the API.
import type { ProfileVisibility, WorkSampleType } from "./profile";

export interface ProjectInput {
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
  // Ids of skills that are on YOUR profile.
  skillIds: string[];
}

export interface BusinessInput {
  companyName: string;
  websiteUrl: string | null;
  industry: string | null;
  // "1-10", "11-50", "51-200", "201-500", or "501+"
  sizeRange: string | null;
  about: string | null;
}
