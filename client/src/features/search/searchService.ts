import { apiClient } from "../../services/apiClient";
import type { ApiSuccessResponse } from "../../types/api";

export interface GlobalSearchItem {
  id: string;
  type: "person" | "post" | "community" | "job" | "project" | "skill";
  title: string;
  description: string;
  imageUrl: string | null;
  meta: string | null;
  href: string;
}
export interface GlobalSearchResults {
  query: string;
  groups: { people: GlobalSearchItem[]; posts: GlobalSearchItem[]; communities: GlobalSearchItem[]; jobs: GlobalSearchItem[]; projects: GlobalSearchItem[]; skills: GlobalSearchItem[] };
  total: number;
  page: number;
  hasMore: boolean;
}

export async function searchSkillBridge(query: string, page = 1): Promise<GlobalSearchResults> {
  const response = await apiClient.get<ApiSuccessResponse<GlobalSearchResults>>("/search", { params: { q: query, page } });
  return response.data.data;
}
