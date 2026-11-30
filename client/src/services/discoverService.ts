import type { ApiSuccessResponse } from "../types/api";
import type { DiscoverFilters, DiscoverRecommendationsResponse, DiscoverResponse, TrendingHashtag } from "../types/discover";
import { apiClient } from "./apiClient";

export async function discoverProfiles(
  filters: DiscoverFilters = {},
): Promise<DiscoverResponse> {
  const response = await apiClient.get<ApiSuccessResponse<DiscoverResponse>>(
    "/discover",
    {
      params: filters,
    },
  );

  return response.data.data;
}

export async function getRecommendedProfiles(): Promise<DiscoverRecommendationsResponse> {
  const response = await apiClient.get<ApiSuccessResponse<DiscoverRecommendationsResponse>>("/discover/recommendations");
  return response.data.data;
}

export async function getTrendingHashtags(): Promise<TrendingHashtag[]> {
  const response = await apiClient.get<ApiSuccessResponse<{ hashtags: TrendingHashtag[] }>>("/discover/trending-hashtags");
  return response.data.data.hashtags;
}
