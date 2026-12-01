import { Router } from "express";
import { optionalAuth } from "../../middleware/optionalAuth";
import { requireAuth, requireWriteAccess } from "../../middleware/requireAuth";
import {
  createComment,
  createPost,
  createRepost,
  deleteComment,
  deletePost,
  getComments,
  getPosts,
  getPostReactions,
  likePost,
  unlikePost,
  sharePostWithConnection,
  removeRepost,
  updateComment,
  updatePost,
  reportPost,
  getProfilePosts,
  reactToPost,
  likeComment,
  unlikeComment,
  getBookmarkedPosts,
  getHiddenPosts,
  savePostBookmark,
  removePostBookmark,
  getPostDrafts,
  createPostDraft,
  updatePostDraft,
  deletePostDraft,
  publishPostDraft,
  setPostPinned,
  getPostLinkPreview,
  limitPostLinkPreview,
  hidePost,
  unhidePost,
} from "./posts.controller";
import { uploadSinglePostMedia } from "../../middleware/uploadPostMedia";
import { uploadPostMediaController } from "./posts.media.controller";

export const postsRouter = Router();

// Posts responses vary by viewer, so they must not be cached.
postsRouter.use((_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
});

// The feed supports anonymous visitors and logged-in users.
postsRouter.get("/", optionalAuth, getPosts);
postsRouter.get("/by-author/:userId", optionalAuth, getProfilePosts);
postsRouter.get("/bookmarks", requireAuth, getBookmarkedPosts);
postsRouter.get("/hidden", requireAuth, getHiddenPosts);

// All remaining Posts endpoints require authentication.
postsRouter.use(requireAuth);
postsRouter.get("/drafts", getPostDrafts);
postsRouter.get("/link-preview", limitPostLinkPreview, getPostLinkPreview);
postsRouter.post("/drafts", requireWriteAccess, createPostDraft);
postsRouter.patch("/drafts/:draftId", requireWriteAccess, updatePostDraft);
postsRouter.delete("/drafts/:draftId", requireWriteAccess, deletePostDraft);
postsRouter.post("/drafts/:draftId/publish", requireWriteAccess, publishPostDraft);
// Upload images and short videos for posts and comments.
postsRouter.post("/media", requireWriteAccess, uploadSinglePostMedia, uploadPostMediaController);

// Create, edit, and delete posts.
postsRouter.post("/", requireWriteAccess, createPost);
postsRouter.patch("/:postId", requireWriteAccess, updatePost);
postsRouter.patch("/:postId/pin", requireWriteAccess, setPostPinned);
postsRouter.delete("/:postId", requireWriteAccess, deletePost);
postsRouter.post("/:postId/reports", reportPost);

// Like and unlike posts.
postsRouter.get("/:postId/likes", getPostReactions);
postsRouter.post("/:postId/likes", requireWriteAccess, likePost);
postsRouter.delete("/:postId/likes", requireWriteAccess, unlikePost);
postsRouter.patch("/:postId/reactions", requireWriteAccess, reactToPost);
postsRouter.put("/:postId/bookmark", requireWriteAccess, savePostBookmark);
postsRouter.delete("/:postId/bookmark", requireWriteAccess, removePostBookmark);
postsRouter.post("/:postId/hide", requireWriteAccess, hidePost);
postsRouter.delete("/:postId/hide", requireWriteAccess, unhidePost);
postsRouter.post("/:postId/shares", requireWriteAccess, sharePostWithConnection);
postsRouter.post("/:postId/reposts", requireWriteAccess, createRepost);
postsRouter.delete("/:postId/reposts", requireWriteAccess, removeRepost);

// Read and manage comments.
postsRouter.get("/:postId/comments", getComments);
postsRouter.post("/:postId/comments", requireWriteAccess, createComment);
postsRouter.post("/:postId/comments/:commentId/likes", requireWriteAccess, likeComment);
postsRouter.delete("/:postId/comments/:commentId/likes", requireWriteAccess, unlikeComment);
postsRouter.post("/:postId/comments/:commentId/reports", reportPost);
postsRouter.patch("/:postId/comments/:commentId", requireWriteAccess, updateComment);
postsRouter.delete("/:postId/comments/:commentId", requireWriteAccess, deleteComment);
