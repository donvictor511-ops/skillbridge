export interface PostAuthor {
  userId: string;
  displayName: string;
  headline: string | null;
  avatarUrl: string | null;
  isFollowedByViewer?: boolean;
}

export type PostReaction = "like" | "love" | "celebrate" | "support" | "insightful";
export type PostVisibility = "public" | "connections" | "private";

export interface PostReactionUser {
  userId: string;
  displayName: string;
  headline: string | null;
  avatarUrl: string | null;
  reactionType: PostReaction;
  createdAt: string;
}

export interface PostReactionPage {
  data: PostReactionUser[];
  nextPage: number | null;
}

export interface PostMention {
  userId: string;
  displayName: string;
}

export interface PostWorkSample {
  id: string;
  title: string;
  description: string;
  workType: string;
  imageUrl: string | null;
  owner: {
    userId: string;
    displayName: string;
  };
}

export interface Post {
  id: string;
  content: string;
  mentions: PostMention[];
  visibility: PostVisibility;
  commentsEnabled: boolean;
  isPinned: boolean;
  workSample: PostWorkSample | null;
  imageUrl: string | null;
  imageUrls: string[];
  videoUrl: string | null;
  createdAt: string;
  updatedAt: string;
  author: PostAuthor;
  repostOf: {
    id: string;
    content: string;
    mentions: PostMention[];
    imageUrl: string | null;
    imageUrls: string[];
    videoUrl: string | null;
    workSample: PostWorkSample | null;
    author: PostAuthor;
  } | null;
  likesCount: number;
  reactionsCount: number;
  repostsCount: number;
  sharesCount: number;
  reactionCounts: Record<PostReaction, number>;
  viewerReaction: PostReaction | null;
  commentsCount: number;
  isLikedByViewer: boolean;
  isRepostedByViewer: boolean;
  isBookmarkedByViewer: boolean;
}

export interface PostDraft {
  id: string;
  content: string;
  workSampleId: string | null;
  workSample: PostWorkSample | null;
  visibility: PostVisibility;
  imageUrl: string | null;
  imageUrls: string[];
  videoUrl: string | null;
  mentionUserIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PostDraftInput {
  content: string;
  workSampleId?: string | null;
  visibility: PostVisibility;
  imageUrl?: string | null;
  imageUrls?: string[];
  videoUrl?: string | null;
  mentionUserIds: string[];
}

export interface PostComment {
  id: string;
  parentCommentId: string | null;
  content: string;
  mentions: PostMention[];
  imageUrl: string | null;
  videoUrl: string | null;
  createdAt: string;
  updatedAt: string;
  author: PostAuthor;
  likesCount: number;
  isLikedByViewer: boolean;
}

export interface PostsFeedResponse {
  data: Post[];
  nextCursor: string | null;
}

export interface SharePostResponse {
  id: string;
  recipientId: string;
  resourceId: string | null;
  createdAt: string;
}

export interface CreatePostInput {
  content: string;
  workSampleId?: string | null;
  visibility: PostVisibility;
  imageUrl?: string | null;
  imageUrls?: string[];
  videoUrl?: string | null;
  mentionUserIds: string[];
}

export interface UpdatePostInput {
  content?: string;
  workSampleId?: string | null;
  visibility?: PostVisibility;
  commentsEnabled?: boolean;
  imageUrl?: string | null;
  imageUrls?: string[];
  videoUrl?: string | null;
}

export interface CreateCommentInput {
  content: string;
  mentionUserIds: string[];
  mentionAllConnections?: boolean;
  parentCommentId?: string;
  imageUrl?: string | null;
  videoUrl?: string | null;
}

export interface UpdateCommentInput {
  content?: string;
  imageUrl?: string | null;
  videoUrl?: string | null;
}
