import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getAccountSessions, revokeAccountSession, revokeOtherAccountSessions } from "./sessionsService";

const sessionsKey = ["auth", "sessions"] as const;

export function useAccountSessions() {
  return useQuery({ queryKey: sessionsKey, queryFn: getAccountSessions, retry: false });
}

export function useRevokeAccountSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: revokeAccountSession,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sessionsKey }),
  });
}

export function useRevokeOtherAccountSessions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: revokeOtherAccountSessions,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sessionsKey }),
  });
}
