import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../utils/appError";
import {
  commentParamsSchema,
  createCommentSchema,
  createPostSchema,
  createRepostSchema,
  postFeedQuerySchema,
  postReactionListQuerySchema,
  postParamsSchema,
  postDraftParamsSchema,
  postDraftPayloadSchema,
  reactToPostSchema,
  sharePostSchema,
  updateCommentSchema,
  updatePostSchema,
} from "./posts.schema";
import {
  createComment as createCommentService,
  createPost as createPostService,
  createRepost as createRepostService,
  deleteComment as deleteCommentService,
  deletePost as deletePostService,
  likePost as likePostService,
  listComments as listCommentsService,
  listPosts as listPostsService,
  unlikePost as unlikePostService,
  sharePostWithConnection as sharePostWithConnectionService,
  removeRepost as removeRepostService,
  updateComment as updateCommentService,
  updatePost as updatePostService,
  reportPost as reportPostService,
  listProfilePosts as listProfilePostsService,
  listBookmarkedPosts as listBookmarkedPostsService,
  listHiddenPosts as listHiddenPostsService,
  listPostReactions as listPostReactionsService,
  reactToPost as reactToPostService,
  toggleCommentLike as toggleCommentLikeService,
  savePostBookmark as savePostBookmarkService,
  removePostBookmark as removePostBookmarkService,
  listPostDrafts as listPostDraftsService,
  createPostDraft as createPostDraftService,
  updatePostDraft as updatePostDraftService,
  deletePostDraft as deletePostDraftService,
  publishPostDraft as publishPostDraftService,
  setPostPinned as setPostPinnedService,
  hidePost as hidePostService,
  unhidePost as unhidePostService,
} from "./posts.service";
import type { AuthUser } from "../auth/auth.types";
import { postLinkPreviewQuerySchema } from "./posts.schema";
import { getPostLinkPreview as getPostLinkPreviewService } from "./linkPreview.service";
import { createFixedWindowLimiter } from "../../middleware/rateLimit";

const postLinkPreviewLimiter = createFixedWindowLimiter({ limit: 120, windowMs: 60_000 });

export function limitPostLinkPreview(req: Request, res: Response, next: NextFunction): void {
  const result = postLinkPreviewLimiter.consume(`user:${req.user?.id ?? req.ip ?? "unknown"}`);
  res.setHeader("RateLimit-Limit", 120);
  res.setHeader("RateLimit-Remaining", result.remaining);
  res.setHeader("RateLimit-Reset", Math.ceil(result.resetAt / 1000));
  if (!result.allowed) {
    res.setHeader("Retry-After", result.retryAfterSeconds);
    res.status(429).json({ error: { code: "RATE_LIMITED", message: "You are requesting link previews too quickly. Please wait and try again." } });
    return;
  }
  next();
}

function getAuthenticatedUser(req: Request): AuthUser {
  if (!req.user) {
    throw new AppError(
      401,
      "UNAUTHENTICATED",
      "Please log in to manage posts.",
    );
  }

  if (!req.user.onboardedAt) {
    throw new AppError(
      403,
      "ONBOARDING_REQUIRED",
      "Complete onboarding before managing posts.",
    );
  }

  return req.user;
}

export async function getPostLinkPreview(req: Request, res: Response): Promise<void> {
  getAuthenticatedUser(req);
  const { url } = postLinkPreviewQuerySchema.parse(req.query);
  res.status(200).json({ data: await getPostLinkPreviewService(url) });
}

export async function getPosts(req: Request, res: Response): Promise<void> {
  const query = postFeedQuerySchema.parse(req.query);
  const result = await listPostsService(req.user, query);

  res.status(200).json(result);
}

export async function getPostReactions(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId } = postParamsSchema.parse(req.params);
  const { page } = postReactionListQuerySchema.parse(req.query);
  res.status(200).json({ data: await listPostReactionsService(user.id, postId, page) });
}

export async function getProfilePosts(req: Request, res: Response): Promise<void> {
  const authorId = z.uuid().parse(req.params.userId);
  const query = postFeedQuerySchema.parse(req.query);
  res.status(200).json(await listProfilePostsService(authorId, req.user, query));
}

export async function getBookmarkedPosts(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  res.status(200).json(await listBookmarkedPostsService(user, postFeedQuerySchema.parse(req.query)));
}

export async function getHiddenPosts(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  res.status(200).json(await listHiddenPostsService(user, postFeedQuerySchema.parse(req.query)));
}

export async function savePostBookmark(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId } = postParamsSchema.parse(req.params);
  res.status(200).json({ data: await savePostBookmarkService(user.id, postId) });
}

export async function removePostBookmark(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId } = postParamsSchema.parse(req.params);
  res.status(200).json({ data: await removePostBookmarkService(user.id, postId) });
}

export async function hidePost(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId } = postParamsSchema.parse(req.params);
  res.status(200).json({ data: await hidePostService(user.id, postId) });
}

export async function unhidePost(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId } = postParamsSchema.parse(req.params);
  res.status(200).json({ data: await unhidePostService(user.id, postId) });
}

export async function reactToPost(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId } = postParamsSchema.parse(req.params);
  const { reactionType } = reactToPostSchema.parse(req.body);
  await reactToPostService(user.id, postId, reactionType);
  res.status(204).send();
}

export async function createPost(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const input = createPostSchema.parse(req.body);
  const result = await createPostService(user.id, input);

  res.status(201).json({ data: result });
}

export async function getPostDrafts(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  res.status(200).json({ data: await listPostDraftsService(user.id) });
}

export async function createPostDraft(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const input = postDraftPayloadSchema.parse(req.body);
  res.status(201).json({ data: await createPostDraftService(user.id, input) });
}

export async function updatePostDraft(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { draftId } = postDraftParamsSchema.parse(req.params);
  const input = postDraftPayloadSchema.parse(req.body);
  res.status(200).json({ data: await updatePostDraftService(user.id, draftId, input) });
}

export async function deletePostDraft(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { draftId } = postDraftParamsSchema.parse(req.params);
  await deletePostDraftService(user.id, draftId);
  res.status(204).send();
}

export async function publishPostDraft(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { draftId } = postDraftParamsSchema.parse(req.params);
  res.status(201).json({ data: await publishPostDraftService(user.id, draftId) });
}

export async function updatePost(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId } = postParamsSchema.parse(req.params);
  const input = updatePostSchema.parse(req.body);
  const result = await updatePostService(user.id, postId, input);

  res.status(200).json({ data: result });
}

export async function deletePost(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId } = postParamsSchema.parse(req.params);

  await deletePostService(user.id, postId);

  res.status(204).send();
}

export async function setPostPinned(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId } = postParamsSchema.parse(req.params);
  const pinned = z.object({ pinned: z.boolean() }).parse(req.body).pinned;
  res.status(200).json({ data: await setPostPinnedService(user.id, postId, pinned) });
}

export async function likePost(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId } = postParamsSchema.parse(req.params);

  await likePostService(user.id, postId);

  res.status(204).send();
}

export async function unlikePost(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId } = postParamsSchema.parse(req.params);

  await unlikePostService(user.id, postId);

  res.status(204).send();
}

export async function sharePostWithConnection(
  req: Request,
  res: Response,
): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId } = postParamsSchema.parse(req.params);
  const input = sharePostSchema.parse(req.body);
  const result = await sharePostWithConnectionService(user.id, postId, input);
  res.status(201).json({ data: result });
}

export async function createRepost(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId } = postParamsSchema.parse(req.params);
  const input = createRepostSchema.parse(req.body ?? {});
  const result = await createRepostService(user.id, postId, input);
  res.status(201).json({ data: result });
}

export async function removeRepost(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId } = postParamsSchema.parse(req.params);
  await removeRepostService(user.id, postId);
  res.status(204).send();
}

export async function getComments(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId } = postParamsSchema.parse(req.params);
  const result = await listCommentsService(user, postId);

  res.status(200).json({ data: result });
}

export async function likeComment(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId, commentId } = commentParamsSchema.parse(req.params);
  await toggleCommentLikeService(user.id, postId, commentId, true);
  res.status(204).send();
}

export async function unlikeComment(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId, commentId } = commentParamsSchema.parse(req.params);
  await toggleCommentLikeService(user.id, postId, commentId, false);
  res.status(204).send();
}

export async function createComment(
  req: Request,
  res: Response,
): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId } = postParamsSchema.parse(req.params);
  const input = createCommentSchema.parse(req.body);
  const result = await createCommentService(user.id, postId, input);

  res.status(201).json({ data: result });
}

export async function updateComment(
  req: Request,
  res: Response,
): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId, commentId } = commentParamsSchema.parse(req.params);
  const input = updateCommentSchema.parse(req.body);
  const result = await updateCommentService(user.id, postId, commentId, input);

  res.status(200).json({ data: result });
}

export async function deleteComment(
  req: Request,
  res: Response,
): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId, commentId } = commentParamsSchema.parse(req.params);

  await deleteCommentService(user.id, postId, commentId);

  res.status(204).send();
}

export async function reportPost(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(req);
  const { postId } = postParamsSchema.parse({ postId: req.params.postId });
  const commentId = req.params.commentId ? commentParamsSchema.parse(req.params).commentId : undefined;
  const input = z.object({
    reason: z.enum(["spam", "harassment", "inappropriate_content", "misinformation", "other"]),
    details: z.string().trim().max(1000).optional(),
  }).parse(req.body);
  await reportPostService(user.id, postId, commentId, input);
  res.status(201).json({ data: { reported: true } });
}
