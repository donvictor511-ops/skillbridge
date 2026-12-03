import { apiClient } from "../../services/apiClient";
import type { ApiSuccessResponse } from "../../types/api";

export interface AccountSession {
  id: string;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface ConnectedAccount {
  provider: "google" | "github" | "linkedin";
  createdAt: string;
}

export interface BlockedAccount {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  createdAt: string;
}

export async function getAccountSessions(): Promise<AccountSession[]> {
  const response = await apiClient.get<ApiSuccessResponse<{ sessions: AccountSession[] }>>("/auth/sessions");
  return response.data.data.sessions;
}

export async function signOutOtherSessions(): Promise<number> {
  const response = await apiClient.delete<ApiSuccessResponse<{ signedOutCount: number }>>("/auth/sessions/others");
  return response.data.data.signedOutCount;
}

export async function signOutAllSessions(): Promise<void> {
  await apiClient.delete("/auth/sessions");
}

export async function changePassword(input: { currentPassword: string; newPassword: string }): Promise<{ message: string; signedOutSessions: number }> {
  const response = await apiClient.post<ApiSuccessResponse<{ message: string; signedOutSessions: number }>>("/auth/password/change", input);
  return response.data.data;
}

export async function requestEmailChange(email: string): Promise<{ message: string }> {
  const response = await apiClient.post<ApiSuccessResponse<{ message: string }>>("/auth/email/change/request", { email });
  return response.data.data;
}

export async function confirmEmailChange(token: string): Promise<{ message: string }> {
  const response = await apiClient.post<ApiSuccessResponse<{ message: string }>>("/auth/email/change/confirm", { token });
  return response.data.data;
}

export interface TwoFactorStatus {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesRemaining: number;
  setupAvailable: boolean;
}

export interface TwoFactorSetupDetails {
  secret: string;
  otpauthUrl: string;
  expiresAt: string;
}

export async function getTwoFactorStatus(): Promise<TwoFactorStatus> {
  const response = await apiClient.get<ApiSuccessResponse<TwoFactorStatus>>("/auth/two-factor/status");
  return response.data.data;
}

export async function startTwoFactorSetup(currentPassword: string): Promise<TwoFactorSetupDetails> {
  const response = await apiClient.post<ApiSuccessResponse<TwoFactorSetupDetails>>("/auth/two-factor/setup", { currentPassword });
  return response.data.data;
}

export async function enableTwoFactor(code: string): Promise<{ enabled: true; recoveryCodes: string[] }> {
  const response = await apiClient.post<ApiSuccessResponse<{ enabled: true; recoveryCodes: string[] }>>("/auth/two-factor/enable", { code });
  return response.data.data;
}

export async function disableTwoFactor(input: { currentPassword: string; code: string }): Promise<void> {
  await apiClient.post("/auth/two-factor/disable", input);
}

export async function getConnectedAccounts(): Promise<ConnectedAccount[]> {
  const response = await apiClient.get<ApiSuccessResponse<{ accounts: ConnectedAccount[] }>>("/auth/connected-accounts");
  return response.data.data.accounts;
}

export async function getBlockedAccounts(): Promise<BlockedAccount[]> {
  const response = await apiClient.get<ApiSuccessResponse<{ users: BlockedAccount[] }>>("/profiles/me/blocks");
  return response.data.data.users;
}

export async function unblockAccount(userId: string): Promise<void> {
  await apiClient.delete(`/profiles/${encodeURIComponent(userId)}/block`);
}

export async function downloadAccountData(): Promise<Blob> {
  const response = await apiClient.get<Blob>("/auth/data-export", { responseType: "blob" });
  return response.data;
}
