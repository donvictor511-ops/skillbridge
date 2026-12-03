import axios from "axios";
import type { ApiSuccessResponse } from "../types/api";
import type { AuthUser, Credentials, LoginResult, TwoFactorLoginChallenge } from "../types/auth";
import { apiClient } from "./apiClient";

interface UserResponseData {
  user: AuthUser;
}

// Returns the logged-in user, or null if nobody is logged in (a normal case).
// Other problems (server down, and so on) are thrown, so the app can tell
// "logged out" apart from "could not check".
export async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    const response =
      await apiClient.get<ApiSuccessResponse<UserResponseData>>("/auth/me");
    return response.data.data.user;
  } catch (error: unknown) {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      return null;
    }
    throw error;
  }
}

export async function login(credentials: Credentials): Promise<LoginResult> {
  const response = await apiClient.post<ApiSuccessResponse<UserResponseData | TwoFactorLoginChallenge>>(
    "/auth/login",
    credentials,
  );
  const data = response.data.data;
  return "user" in data ? data.user : data;
}

export async function verifyTwoFactorLogin(input: { challengeToken?: string; code: string }): Promise<AuthUser> {
  const response = await apiClient.post<ApiSuccessResponse<UserResponseData>>("/auth/two-factor/login/verify", input);
  return response.data.data.user;
}

export async function getTwoFactorLoginChallenge(): Promise<{ method: "authenticator" | "sms"; maskedPhone: string | null }> {
  const response = await apiClient.get<ApiSuccessResponse<{ method: "authenticator" | "sms"; maskedPhone: string | null }>>("/auth/two-factor/login/challenge");
  return response.data.data;
}

export async function resendTwoFactorLoginSms(challengeToken?: string): Promise<{ maskedPhone: string }> {
  const response = await apiClient.post<ApiSuccessResponse<{ maskedPhone: string }>>(
    "/auth/two-factor/login/resend",
    challengeToken ? { challengeToken } : {},
  );
  return response.data.data;
}

export async function submitAccountAppeal(input: Credentials & { message: string }): Promise<void> {
  await apiClient.post("/auth/account-appeals", input);
}

// Creates the account. The server also starts a session (sets the cookie).
export async function register(credentials: Credentials): Promise<AuthUser> {
  const response = await apiClient.post<ApiSuccessResponse<UserResponseData>>(
    "/auth/register",
    credentials,
  );
  return response.data.data.user;
}

export async function logout(): Promise<void> {
  await apiClient.post("/auth/logout");
}

export async function requestPasswordReset(email: string): Promise<{ delivery: "email" | "sms"; message: string }> {
  const response = await apiClient.post<ApiSuccessResponse<{ delivery: "email" | "sms"; message: string }>>("/auth/password-reset/request", { email });
  return response.data.data;
}

export async function completePasswordReset(
  input: { token: string; password: string } | { email: string; code: string; password: string },
): Promise<void> {
  await apiClient.post("/auth/password-reset/complete", input);
}
