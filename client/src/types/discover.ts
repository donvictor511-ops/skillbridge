import type { Capability } from "./onboarding";
import type { AvailabilityStatus } from "./profile";

export interface DiscoverSkill {
  id: string;
  name: string;
}

export interface DiscoverProfile {
  userId: string;
  displayName: string;
  headline: string | null;
  location: string | null;
  availabilityStatus?: AvailabilityStatus | null;
  avatarUrl: string | null;
  accountTypes: Capability[];
  skills: DiscoverSkill[];
  workSampleCount?: number;
  featuredWork?: { title: string; imageUrl: string | null; workType: string } | null;
  mutualConnectionCount?: number;
  sharedSkills?: string[];
  reasons?: string[];
}

export interface DiscoverRecommendationsResponse { recommendations: DiscoverProfile[]; }

export interface TrendingHashtag {
  tag: string;
  postCount: number;
}

export interface DiscoverPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface DiscoverResponse {
  profiles: DiscoverProfile[];
  pagination: DiscoverPagination;
}

export interface DiscoverFilters {
  search?: string;
  skill?: string;
  location?: string;
  accountType?: Capability;
  availabilityStatus?: AvailabilityStatus;
  networkStatus?: "not_connected" | "connected" | "pending";
  workSamplesAvailable?: boolean;
  sortBy?: "recommended" | "recent";
  page?: number;
  limit?: number;
}
