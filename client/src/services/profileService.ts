import type { ApiSuccessResponse } from "../types/api";
import type { OwnerProfile, PublicProfile } from "../types/profile";
import { apiClient } from "./apiClient";

interface ProfileResponseData<T> {
  profile: T;
}

export type ProfileImageType = "avatar" | "cover";

export interface PrivacyListUser {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  createdAt: string;
}

export interface ProfileFollowUser {
  userId: string;
  displayName: string;
  headline: string | null;
  avatarUrl: string | null;
}

export interface ProfileFollowPage {
  data: ProfileFollowUser[];
  nextPage: number | null;
}

interface ProfileImageResponse {
  imageUrl: string;
  imageType: ProfileImageType;
}

// Your own profile (needs a login).
export async function getMyProfile(): Promise<OwnerProfile> {
  const response =
    await apiClient.get<ApiSuccessResponse<ProfileResponseData<OwnerProfile>>>(
      "/profiles/me",
    );

  return response.data.data.profile;
}

// Someone's profile, as the current visitor is allowed to see it.
export async function getProfile(userId: string): Promise<PublicProfile> {
  const response = await apiClient.get<
    ApiSuccessResponse<ProfileResponseData<PublicProfile>>
  >(`/profiles/${encodeURIComponent(userId)}`);

  return response.data.data.profile;
}

export async function getProfileFollows(userId: string, direction: "followers" | "following", page = 1): Promise<ProfileFollowPage> {
  const response = await apiClient.get<ApiSuccessResponse<ProfileFollowPage>>(`/profiles/${encodeURIComponent(userId)}/follows`, { params: { direction, page } });
  return response.data.data;
}

export async function blockProfileUser(userId: string): Promise<void> {
  await apiClient.post(`/profiles/${encodeURIComponent(userId)}/block`);
}

export async function setProfileUserMuted(userId: string, muted: boolean): Promise<void> {
  const path = `/profiles/${encodeURIComponent(userId)}/mute`;
  if (muted) await apiClient.post(path);
  else await apiClient.delete(path);
}

export async function getBlockedProfileUsers(): Promise<PrivacyListUser[]> {
  const response = await apiClient.get<ApiSuccessResponse<{ users: PrivacyListUser[] }>>("/profiles/me/blocks");
  return response.data.data.users;
}

export async function getMutedProfileUsers(): Promise<PrivacyListUser[]> {
  const response = await apiClient.get<ApiSuccessResponse<{ users: PrivacyListUser[] }>>("/profiles/me/mutes");
  return response.data.data.users;
}

export async function unblockProfileUser(userId: string): Promise<void> {
  await apiClient.delete(`/profiles/${encodeURIComponent(userId)}/block`);
}

export async function reportProfileUser(
  userId: string,
  input: { reason: string; details?: string },
): Promise<void> {
  await apiClient.post(`/profiles/${encodeURIComponent(userId)}/report`, input);
}

export async function reportWorkSample(
  userId: string,
  workId: string,
  input: { reason: "stolen_work" | "misleading_claim" | "confidential_content" | "other"; details?: string },
): Promise<void> {
  await apiClient.post(`/profiles/${encodeURIComponent(userId)}/work/${encodeURIComponent(workId)}/reports`, input);
}

// Upload a profile picture or cover image to Cloudinary through our backend.
export async function uploadProfileImage(
  imageType: ProfileImageType,
  file: File,
): Promise<ProfileImageResponse> {
  const formData = new FormData();
  formData.append("image", file);

  const response = await apiClient.post<
    ApiSuccessResponse<ProfileImageResponse>
  >(`/profiles/me/images/${imageType}`, formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

  return response.data.data;
}
