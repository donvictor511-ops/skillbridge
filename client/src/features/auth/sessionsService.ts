import type { ApiSuccessResponse } from "../../types/api";
import { apiClient } from "../../services/apiClient";

export interface AccountSession {
  id: string;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export async function getAccountSessions(): Promise<AccountSession[]> {
  const response = await apiClient.get<ApiSuccessResponse<{ sessions: AccountSession[] }>>("/auth/sessions");
  return response.data.data.sessions;
}

export async function revokeAccountSession(sessionId: string): Promise<void> {
  await apiClient.delete(`/auth/sessions/${encodeURIComponent(sessionId)}`);
}

export async function revokeOtherAccountSessions(): Promise<{ revokedCount: number }> {
  const response = await apiClient.delete<ApiSuccessResponse<{ revokedCount: number }>>("/auth/sessions/others");
  return response.data.data;
}
