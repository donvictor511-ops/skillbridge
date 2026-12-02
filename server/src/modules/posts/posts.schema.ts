import { z } from "zod";

const uuidSchema = z.string().uuid();

const mediaUrlSchema = z
  .string()
  .url()
  .max(2048)
  .refine((url) => url.startsWith("https://"), "Media URLs must use HTTPS.")
  .nullable()
  .optional();
const imageUrlsSchema = z.array(z.string().url().max(2048).refine((url) => url.startsWith("https://"), "Media URLs must use HTTPS.")).max(10).optional();
const mentionUserIdsSchema = z.array(uuidSchema).max(20).default([]).transform((ids) => [...new Set(ids)]);

export const postLinkPreviewQuerySchema = z.object({ url: z.string().trim().url().max(2048) });

export const postParamsSchema = z.object({
  postId: uuidSchema,
});

export const postDraftParamsSchema = z.object({ draftId: uuidSchema });

export const postDraftPayloadSchema = z.object({
  content: z.string().trim().max(3000).default(""),
  workSampleId: uuidSchema.nullable().optional(),
  mentionUserIds: mentionUserIdsSchema,
  visibility: z.enum(["public", "connections", "private"]).default("public"),
  imageUrl: mediaUrlSchema,
  imageUrls: imageUrlsSchema,
  videoUrl: mediaUrlSchema,
}).refine((data) => !((data.imageUrl || data.imageUrls?.length) && data.videoUrl), {
  message: "Attach either an image or a video, not both.",
}).refine((data) => Boolean(data.content || data.workSampleId || data.imageUrl || data.imageUrls?.length || data.videoUrl), {
  message: "Add some text or attach an image or video before saving a draft.",
});

export const sharePostSchema = z.object({ recipientId: uuidSchema });
export const createRepostSchema = z.object({
  commentary: z.string().trim().max(3000).default(""),
});

export const commentParamsSchema = z.object({
  postId: uuidSchema,
  commentId: uuidSchema,
});

export const createPostSchema = z.object({
  content: z.string().trim().max(3000).default(""),
  workSampleId: uuidSchema.nullable().optional(),
  mentionUserIds: mentionUserIdsSchema,
  visibility: z.enum(["public", "connections", "private"]).default("public"),
  commentsEnabled: z.boolean().default(true),
  imageUrl: mediaUrlSchema,
  imageUrls: imageUrlsSchema,
  videoUrl: mediaUrlSchema,
}).refine((data) => !((data.imageUrl || data.imageUrls?.length) && data.videoUrl), {
  message: "Attach either an image or a video, not both.",
}).refine((data) => Boolean(data.content || data.workSampleId || data.imageUrl || data.imageUrls?.length || data.videoUrl), {
  message: "Add some text or attach an image or video.",
});

export const updatePostSchema = z
  .object({
    content: z.string().trim().min(1).max(3000).optional(),
    workSampleId: uuidSchema.nullable().optional(),
    visibility: z.enum(["public", "connections", "private"]).optional(),
    commentsEnabled: z.boolean().optional(),
    imageUrl: mediaUrlSchema,
    imageUrls: imageUrlsSchema,
    videoUrl: mediaUrlSchema,
  })
  .refine((data) => !((data.imageUrl || data.imageUrls?.length) && data.videoUrl), {
    message: "Attach either an image or a video, not both.",
  })
  .refine(
    (data) =>
      data.content !== undefined ||
      data.workSampleId !== undefined ||
      data.visibility !== undefined ||
      data.commentsEnabled !== undefined ||
      data.imageUrl !== undefined ||
      data.imageUrls !== undefined ||
      data.videoUrl !== undefined,
    {
      message: "Provide content, imageUrl, or videoUrl to update.",
    },
  );

export const createCommentSchema = z.object({
  content: z.string().trim().min(1).max(2000),
  mentionUserIds: mentionUserIdsSchema,
  mentionAllConnections: z.boolean().default(false),
  parentCommentId: uuidSchema.optional(),
  imageUrl: mediaUrlSchema,
  videoUrl: mediaUrlSchema,
}).refine((data) => !(data.imageUrl && data.videoUrl), {
  message: "Attach either an image or a video, not both.",
}).refine((data) => !data.mentionAllConnections || /(?:^|\s)@all(?:\s|$)/i.test(data.content), {
  message: "Include @all in the comment to mention all connections.",
});

export const reactToPostSchema = z.object({ reactionType: z.enum(["like", "love", "celebrate", "support", "insightful"]) });

export const updateCommentSchema = z
  .object({
    content: z.string().trim().min(1).max(2000).optional(),
    imageUrl: mediaUrlSchema,
    videoUrl: mediaUrlSchema,
  })
  .refine((data) => !(data.imageUrl && data.videoUrl), {
    message: "Attach either an image or a video, not both.",
  })
  .refine(
    (data) =>
      data.content !== undefined ||
      data.imageUrl !== undefined ||
      data.videoUrl !== undefined,
    {
      message: "Provide content, imageUrl, or videoUrl to update.",
    },
  );

export const postFeedQuerySchema = z.object({
  cursor: uuidSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  scope: z.enum(["all", "connections"]).default("all"),
});

export const postReactionListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100).default(1),
});

export type CreatePostInput = z.infer<typeof createPostSchema>;
export type PostDraftPayload = z.infer<typeof postDraftPayloadSchema>;
export type UpdatePostInput = z.infer<typeof updatePostSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type UpdateCommentInput = z.infer<typeof updateCommentSchema>;
export type PostFeedQuery = z.infer<typeof postFeedQuerySchema>;
export type SharePostInput = z.infer<typeof sharePostSchema>;
export type CreateRepostInput = z.infer<typeof createRepostSchema>;
