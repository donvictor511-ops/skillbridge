import { useQuery } from "@tanstack/react-query";
import { searchSkillBridge } from "./searchService";

export const globalSearchKey = (query: string, page = 1) => ["global-search", query, page] as const;
export function useGlobalSearch(query: string, enabled = true, page = 1) {
  return useQuery({ queryKey: globalSearchKey(query, page), queryFn: () => searchSkillBridge(query, page), enabled: enabled && query.trim().length >= 2, staleTime: 30_000, retry: false });
}
