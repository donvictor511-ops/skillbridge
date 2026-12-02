import { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../db/prisma";
import { AppError } from "../../utils/appError";
import type { AuthUser } from "../auth/auth.types";
import { notifyAdministrators } from "../notifications/notifications.service";
import { assessContent, saveModerationCase } from "../moderation/moderation.service";
import { visiblePostWhere } from "./postVisibility";
import type {
  CreatePostInput,
  PostFeedQuery,
  UpdatePostInput,
  CreateCommentInput,
  UpdateCommentInput,
  SharePostInput,
  CreateRepostInput,
  PostDraftPayload,
} from "./posts.schema";

const postAuthorSelect = {
  id: true,
  profile: {
    select: {
      displayName: true,
      headline: true,
      avatarUrl: true,
      visibility: true,
    },
  },
} satisfies Prisma.UserSelect;

const postWorkSampleSelect = {
  id: true,
  title: true,
  description: true,
  workType: true,
  imageUrl: true,
  visibility: true,
  profile: { select: { userId: true, displayName: true, visibility: true } },
} satisfies Prisma.PortfolioProjectSelect;

type PostWorkSample = Prisma.PortfolioProjectGetPayload<{ select: typeof postWorkSampleSelect }>;
type PostVisibilityValue = "public" | "connections" | "private";

function formatWorkSample(
  workSample: PostWorkSample | null,
  postAuthorId: string,
  postVisibility: PostVisibilityValue,
) {
  if (!workSample) return null;

  const ownerOnly = workSample.visibility === "private" || workSample.profile.visibility === "private";
  if (ownerOnly && (workSample.profile.userId !== postAuthorId || postVisibility !== "private")) return null;

  const membersOnly = workSample.visibility === "members" || workSample.profile.visibility === "members";
  if (membersOnly && postVisibility === "public") return null;

  return {
    id: workSample.id,
    title: workSample.title,
    description: workSample.description,
    workType: workSample.workType,
    imageUrl: workSample.imageUrl,
    owner: {
      userId: workSample.profile.userId,
      displayName: workSample.profile.displayName,
    },
  };
}

type WorkSampleStore = Pick<Prisma.TransactionClient, "portfolioProject">;

async function ensureWorkSampleCanBeShared(
  store: WorkSampleStore,
  authorId: string,
  workSampleId: string | null | undefined,
  postVisibility: PostVisibilityValue,
): Promise<void> {
  if (!workSampleId) return;

  const workSample = await store.portfolioProject.findUnique({
    where: { id: workSampleId },
    select: { visibility: true, profile: { select: { userId: true, visibility: true } } },
  });
  if (!workSample) throw new AppError(404, "WORK_SAMPLE_NOT_FOUND", "This work sample is no longer available to share.");

  const isOwner = workSample.profile.userId === authorId;
  const ownerOnly = workSample.visibility === "private" || workSample.profile.visibility === "private";
  if (ownerOnly && !isOwner) throw new AppError(404, "WORK_SAMPLE_NOT_FOUND", "This work sample is no longer available to share.");
  if (ownerOnly && postVisibility !== "private") {
    throw new AppError(400, "WORK_SAMPLE_VISIBILITY_MISMATCH", "A private work sample can only be attached to a post visible to you.");
  }

  const membersOnly = workSample.visibility === "members" || workSample.profile.visibility === "members";
  if (membersOnly && postVisibility === "public") {
    throw new AppError(400, "WORK_SAMPLE_VISIBILITY_MISMATCH", "This work sample is visible to members only. Set the post visibility to connections or private to share it.");
  }
}

const postWorkSampleRelation = { select: postWorkSampleSelect };

const postSelect = {
  id: true,
  content: true,
  visibility: true,
  commentsEnabled: true,
  pinnedAt: true,
  moderationStatus: true,
  imageUrl: true,
  imageUrls: true,
  videoUrl: true,
  createdAt: true,
  updatedAt: true,
  authorId: true,
  author: {
    select: postAuthorSelect,
  },
  workSample: postWorkSampleRelation,
  mentions: { select: { userId: true, displayName: true } },
  repostOf: {
    select: {
      id: true,
      authorId: true,
      content: true,
      visibility: true,
      imageUrl: true,
      imageUrls: true,
      videoUrl: true,
      workSample: postWorkSampleRelation,
      author: { select: postAuthorSelect },
      mentions: { select: { userId: true, displayName: true } },
      _count: { select: { reposts: { where: { moderationStatus: "published" } } } },
    },
  },
  _count: {
    select: {
      likes: true,
      comments: { where: { moderationStatus: "published" } },
      reposts: { where: { moderationStatus: "published" } },
    },
  },
} satisfies Prisma.PostSelect;

function postNotFound(): AppError {
  return new AppError(404, "POST_NOT_FOUND", "Post not found.");
}

async function notifyPostMentions(
  tx: Prisma.TransactionClient,
  input: { authorId: string; postId: string; content: string; mentionTargets: PostMentionTarget[]; mentionAllConnections?: boolean; message?: string; resourceTargetId?: string },
): Promise<void> {
  const mentionedUserIds = new Set(input.mentionTargets.map(({ userId }) => userId));
  const allConnectionUserIds = new Set<string>();
  if (input.mentionAllConnections) {
    const acceptedConnections = await tx.connection.findMany({
      where: {
        status: "accepted",
        OR: [{ userLowId: input.authorId }, { userHighId: input.authorId }],
      },
      select: { userLowId: true, userHighId: true },
    });
    for (const connection of acceptedConnections) {
      const userId = connection.userLowId === input.authorId ? connection.userHighId : connection.userLowId;
      mentionedUserIds.add(userId);
      allConnectionUserIds.add(userId);
    }
  }
  const mentionIds = [...mentionedUserIds].filter((userId) => userId !== input.authorId);
  if (!mentionIds.length) return;
  const users = await tx.user.findMany({
    where: {
      id: { in: mentionIds },
      onboardedAt: { not: null },
      ...(input.mentionAllConnections ? {
        blocksMade: { none: { blockedId: input.authorId } },
        blocksReceived: { none: { blockerId: input.authorId } },
      } : {}),
    },
    select: { id: true, profile: { select: { displayName: true } } },
  });
  for (const user of users) {
    const displayName = user.profile?.displayName.trim();
    if (!displayName || (!allConnectionUserIds.has(user.id) && !input.content.toLowerCase().includes(`@${displayName}`.toLowerCase()))) continue;
    const canViewPost = await tx.post.findFirst({
      where: { id: input.postId, moderationStatus: "published", AND: [visiblePostWhere(user.id)] },
      select: { id: true },
    });
    if (!canViewPost) continue;
    await tx.notification.create({
      data: { recipientId: user.id, actorId: input.authorId, type: "post_mention", message: input.message ?? "mentioned you in a post.", resourceId: input.postId, ...(input.resourceTargetId ? { resourceTargetId: input.resourceTargetId } : {}) },
    });
  }
}

interface PostMentionTarget {
  userId: string;
  displayName: string;
}

function contentMentionsDisplayName(content: string, displayName: string): boolean {
  const escapedName = displayName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|\\s)@${escapedName}(?=$|[^\\p{L}\\p{N}_])`, "iu").test(content);
}

async function resolvePostMentionTargets(
  tx: Prisma.TransactionClient,
  authorId: string,
  content: string,
  mentionUserIds: string[],
): Promise<PostMentionTarget[]> {
  const userIds = [...new Set(mentionUserIds)].filter((userId) => userId !== authorId);
  if (!userIds.length) return [];

  const users = await tx.user.findMany({
    where: { id: { in: userIds }, onboardedAt: { not: null } },
    select: { id: true, profile: { select: { displayName: true } } },
  });
  return users.flatMap((user) => {
    const displayName = user.profile?.displayName.trim();
    return displayName && contentMentionsDisplayName(content, displayName)
      ? [{ userId: user.id, displayName }]
      : [];
  });
}

async function findAccessiblePost(
  postId: string,
  viewer: Pick<AuthUser, "id">,
) {
  const post = await prisma.post.findFirst({
    where: {
      id: postId,
      moderationStatus: "published",
      AND: [
        visiblePostWhere(viewer.id),
        {
          OR: [
            { repostOfId: null },
            {
              repostOf: {
                is: {
                  moderationStatus: "published",
                  AND: [visiblePostWhere(viewer.id)],
                },
              },
            },
          ],
        },
      ],
    },
    select: { id: true, authorId: true, repostOfId: true, commentsEnabled: true },
  });

  if (!post) {
    throw postNotFound();
  }

  return post;
}

function formatPost(
  post: Prisma.PostGetPayload<{ select: typeof postSelect }>,
  isLikedByViewer = false,
  isRepostedByViewer = false,
  reactionCounts: Record<ReactionType, number> = emptyReactionCounts(),
  viewerReaction: ReactionType | null = null,
  isFollowedByViewer = false,
  isBookmarkedByViewer = false,
  sharesCount = 0,
) {
  const source = post.repostOf;
  const originalAuthor = source?.author;
  return {
    id: post.id,
    content: post.content,
    mentions: post.mentions,
    moderationStatus: post.moderationStatus,
    imageUrl: post.imageUrl,
    imageUrls: post.imageUrls.length ? post.imageUrls : post.imageUrl ? [post.imageUrl] : [],
    videoUrl: post.videoUrl,
    createdAt: post.createdAt.toISOString(),
    updatedAt: post.updatedAt.toISOString(),
    author: {
      userId: post.author.id,
      displayName: post.author.profile?.displayName ?? "Unavailable profile",
      headline: post.author.profile?.headline ?? null,
      avatarUrl: post.author.profile?.avatarUrl ?? null,
      isFollowedByViewer,
    },
    workSample: formatWorkSample(post.workSample, post.authorId, post.visibility),
    repostOf: source && originalAuthor ? {
      id: source.id,
      content: source.content,
      mentions: source.mentions,
      imageUrl: source.imageUrl,
      imageUrls: source.imageUrls.length ? source.imageUrls : source.imageUrl ? [source.imageUrl] : [],
      videoUrl: source.videoUrl,
      workSample: formatWorkSample(source.workSample, source.authorId, source.visibility),
      author: {
        userId: originalAuthor.id,
        displayName: originalAuthor.profile?.displayName ?? "Unavailable profile",
        headline: originalAuthor.profile?.headline ?? null,
        avatarUrl: originalAuthor.profile?.avatarUrl ?? null,
      },
    } : null,
    likesCount: reactionCounts.like,
    reactionsCount: Object.values(reactionCounts).reduce((sum, count) => sum + count, 0),
    repostsCount: source?._count.reposts ?? post._count.reposts,
    sharesCount,
    reactionCounts,
    viewerReaction,
    commentsCount: post._count.comments,
    isLikedByViewer,
    isRepostedByViewer,
    isBookmarkedByViewer,
    visibility: post.visibility,
    commentsEnabled: post.commentsEnabled,
    isPinned: Boolean(post.pinnedAt),
  };
}

export async function listPosts(
  viewer: AuthUser | undefined,
  query: PostFeedQuery,
  bookmarksOnly = false,
  hiddenOnly = false,
) {
  if (hiddenOnly && !viewer) {
    throw new AppError(401, "LOGIN_REQUIRED", "Log in to view your hidden posts.");
  }
  if (query.scope === "connections" && !viewer) {
    throw new AppError(401, "LOGIN_REQUIRED", "Log in to view your connections feed.");
  }
  const networkAuthorWhere: Prisma.PostWhereInput | undefined = query.scope === "connections" && viewer
    ? {
        OR: [
          { authorId: viewer.id },
          { author: { is: { connectionsLow: { some: { userHighId: viewer.id, status: "accepted" } } } } },
          { author: { is: { connectionsHigh: { some: { userLowId: viewer.id, status: "accepted" } } } } },
        ],
      }
    : undefined;
  const visibilityWhere: Prisma.PostWhereInput = {
    AND: [{ moderationStatus: "published" }, visiblePostWhere(viewer?.id)],
  };
  const sourceVisibilityWhere: Prisma.PostWhereInput = {
    AND: [
      { moderationStatus: "published" },
      visiblePostWhere(viewer?.id),
      ...(viewer ? [{ author: { is: { mutesReceived: { none: { muterId: viewer.id } } } } }] : []),
      ...(viewer && !hiddenOnly ? [{ hiddenBy: { none: { userId: viewer.id } } }] : []),
    ],
  };
  const feedVisibilityWhere: Prisma.PostWhereInput = {
    AND: [
      visibilityWhere,
      ...(networkAuthorWhere ? [networkAuthorWhere] : []),
      ...(viewer ? [{ author: { is: { mutesReceived: { none: { muterId: viewer.id } } } } }] : []),
      ...(viewer ? [{ hiddenBy: hiddenOnly ? { some: { userId: viewer.id } } : { none: { userId: viewer.id } } }] : []),
      { OR: [{ repostOfId: null }, { repostOf: { is: sourceVisibilityWhere } }] },
      ...(bookmarksOnly && viewer ? [{ bookmarks: { some: { userId: viewer.id } } }] : []),
    ],
  };

  let cursorDate: Date | undefined;

  if (query.cursor) {
    const cursorPost = await prisma.post.findFirst({
      where: {
        AND: [{ id: query.cursor }, feedVisibilityWhere],
      },
      select: {
        id: true,
        createdAt: true,
      },
    });

    if (!cursorPost) {
      throw postNotFound();
    }

    cursorDate = cursorPost.createdAt;
  }

  const posts = await prisma.post.findMany({
    where: {
      AND: [
        feedVisibilityWhere,
        ...(cursorDate
          ? [
              {
                OR: [
                  { createdAt: { lt: cursorDate } },
                  {
                    createdAt: cursorDate,
                    id: { lt: query.cursor! },
                  },
                ],
              },
            ]
          : []),
      ],
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: query.limit + 1,
    select: postSelect,
  });

  const hasMore = posts.length > query.limit;
  const page = posts.slice(0, query.limit);

  const postIds = page.map((post) => post.id);
  const [viewerReactions, groupedReactions, followedAuthors, viewerBookmarks, sharedPosts] = postIds.length ? await Promise.all([
    viewer ? prisma.postLike.findMany({
        where: {
          userId: viewer.id,
          postId: { in: postIds },
        },
        select: { postId: true, reactionType: true },
      }) : Promise.resolve([]),
    prisma.postLike.groupBy({ by: ["postId", "reactionType"], where: { postId: { in: postIds } }, _count: { _all: true } }),
    viewer ? prisma.follow.findMany({ where: { followerId: viewer.id, followedId: { in: page.map((post) => post.authorId) } }, select: { followedId: true } }) : Promise.resolve([]),
    viewer ? prisma.postBookmark.findMany({ where: { userId: viewer.id, postId: { in: postIds } }, select: { postId: true } }) : Promise.resolve([]),
    prisma.notification.groupBy({ by: ["resourceId"], where: { type: "post_shared", resourceId: { in: [...new Set(page.map((post) => post.repostOf?.id ?? post.id))] } }, _count: { _all: true } }),
  ]) : [[], [], [], [], []];

  const sourceIds = page.map((post) => post.repostOf?.id ?? post.id);
  const repostedPostIds = viewer && sourceIds.length > 0
    ? await prisma.post.findMany({
        where: { authorId: viewer.id, repostOfId: { in: sourceIds } },
        select: { repostOfId: true },
      })
    : [];

  const viewerReactionByPost = new Map(viewerReactions.map((reaction) => [reaction.postId, reaction.reactionType]));
  const reactionsByPost = new Map<string, Record<ReactionType, number>>();
  for (const postId of postIds) reactionsByPost.set(postId, emptyReactionCounts());
  for (const reaction of groupedReactions) {
    const counts = reactionsByPost.get(reaction.postId);
    if (counts) counts[reaction.reactionType] = reaction._count._all;
  }
  const repostedPostIdSet = new Set(repostedPostIds.map((repost) => repost.repostOfId));
  const followedAuthorIds = new Set(followedAuthors.map((follow) => follow.followedId));
  const bookmarkedPostIds = new Set(viewerBookmarks.map((bookmark) => bookmark.postId));
  const sharesByPost = new Map(sharedPosts.flatMap((item) => item.resourceId ? [[item.resourceId, item._count._all] as const] : []));

  return {
    data: page.map((post) => formatPost(
      post,
      viewerReactionByPost.get(post.id) === "like",
      repostedPostIdSet.has(post.repostOf?.id ?? post.id),
      reactionsByPost.get(post.id),
      viewerReactionByPost.get(post.id) ?? null,
      followedAuthorIds.has(post.author.id),
      bookmarkedPostIds.has(post.id),
      sharesByPost.get(post.repostOf?.id ?? post.id) ?? 0,
    )),
    nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
  };
}

export async function listBookmarkedPosts(viewer: AuthUser, query: PostFeedQuery) {
  return listPosts(viewer, query, true);
}

export async function listHiddenPosts(viewer: AuthUser, query: PostFeedQuery) {
  return listPosts(viewer, query, false, true);
}

export async function savePostBookmark(userId: string, postId: string) {
  await findAccessiblePost(postId, { id: userId });
  await prisma.postBookmark.upsert({ where: { postId_userId: { postId, userId } }, create: { postId, userId }, update: {} });
  return { isBookmarked: true };
}

export async function removePostBookmark(userId: string, postId: string) {
  await prisma.postBookmark.deleteMany({ where: { postId, userId } });
  return { isBookmarked: false };
}

export async function hidePost(userId: string, postId: string) {
  await findAccessiblePost(postId, { id: userId });
  await prisma.userHiddenPost.upsert({
    where: { userId_postId: { userId, postId } },
    create: { userId, postId },
    update: {},
  });
  return { isHidden: true };
}

export async function unhidePost(userId: string, postId: string) {
  await prisma.userHiddenPost.deleteMany({ where: { userId, postId } });
  return { isHidden: false };
}

type ReactionType = "like" | "love" | "celebrate" | "support" | "insightful";
function emptyReactionCounts(): Record<ReactionType, number> { return { like: 0, love: 0, celebrate: 0, support: 0, insightful: 0 }; }

export async function listProfilePosts(authorId: string, viewer: AuthUser | undefined, query: PostFeedQuery) {
  const profile = await prisma.profile.findUnique({ where: { userId: authorId }, select: { visibility: true } });
  if (!profile) throw new AppError(404, "PROFILE_NOT_FOUND", "Profile not found.");
  const isOwner = viewer?.id === authorId;
  if (profile.visibility === "private" && !isOwner) throw new AppError(404, "PROFILE_NOT_FOUND", "Profile not found.");
  if (profile.visibility === "members" && !viewer) throw new AppError(401, "LOGIN_REQUIRED", "Log in to view this profile.");
  if (viewer && !isOwner) {
    const blocked = await prisma.userBlock.findFirst({ where: { OR: [{ blockerId: viewer.id, blockedId: authorId }, { blockerId: authorId, blockedId: viewer.id }] }, select: { blockerId: true } });
    if (blocked) throw new AppError(404, "PROFILE_NOT_FOUND", "Profile not found.");
  }
  let cursorWhere: Prisma.PostWhereInput = {};
  if (query.cursor) {
    const cursorPost = await prisma.post.findFirst({ where: { AND: [visiblePostWhere(viewer?.id), { id: query.cursor, authorId, moderationStatus: "published", repostOfId: null }] }, select: { id: true, createdAt: true, pinnedAt: true } });
    if (!cursorPost) throw postNotFound();
    const olderByDate = [
      { createdAt: { lt: cursorPost.createdAt } },
      { createdAt: cursorPost.createdAt, id: { lt: cursorPost.id } },
    ];
    cursorWhere = cursorPost.pinnedAt
      ? {
          OR: [
            { pinnedAt: { lt: cursorPost.pinnedAt } },
            { pinnedAt: null },
            { pinnedAt: cursorPost.pinnedAt, OR: olderByDate },
          ],
        }
      : { pinnedAt: null, OR: olderByDate };
  }
  const posts = await prisma.post.findMany({
    where: { AND: [visiblePostWhere(viewer?.id), { authorId, moderationStatus: "published", repostOfId: null }, cursorWhere] },
    orderBy: [{ pinnedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }, { id: "desc" }], take: query.limit + 1, select: postSelect,
  });
  const hasMore = posts.length > query.limit;
  const page = posts.slice(0, query.limit);
  const ids = page.map((post) => post.id);
  const [reactions, grouped, reposted, authorFollow, bookmarks, sharedPosts] = ids.length ? await Promise.all([
    viewer ? prisma.postLike.findMany({ where: { userId: viewer.id, postId: { in: ids } }, select: { postId: true, reactionType: true } }) : Promise.resolve([]),
    prisma.postLike.groupBy({ by: ["postId", "reactionType"], where: { postId: { in: ids } }, _count: { _all: true } }),
    viewer ? prisma.post.findMany({ where: { authorId: viewer.id, repostOfId: { in: ids } }, select: { repostOfId: true } }) : Promise.resolve([]),
    viewer && viewer.id !== authorId ? prisma.follow.findUnique({ where: { followerId_followedId: { followerId: viewer.id, followedId: authorId } }, select: { followerId: true } }) : Promise.resolve(null),
    viewer ? prisma.postBookmark.findMany({ where: { userId: viewer.id, postId: { in: ids } }, select: { postId: true } }) : Promise.resolve([]),
    prisma.notification.groupBy({ by: ["resourceId"], where: { type: "post_shared", resourceId: { in: ids } }, _count: { _all: true } }),
  ]) : [[], [], [], null, [], []];
  const byPost = new Map<string, Record<ReactionType, number>>();
  for (const id of ids) byPost.set(id, emptyReactionCounts());
  for (const row of grouped) { const count = byPost.get(row.postId); if (count) count[row.reactionType] = row._count._all; }
  const viewerReaction = new Map(reactions.map((row) => [row.postId, row.reactionType]));
  const repostedIds = new Set(reposted.map((row) => row.repostOfId).filter((id): id is string => Boolean(id)));
  const bookmarkedIds = new Set(bookmarks.map((row) => row.postId));
  const sharesByPost = new Map(sharedPosts.flatMap((item) => item.resourceId ? [[item.resourceId, item._count._all] as const] : []));
  return { data: page.map((post) => formatPost(post, viewerReaction.get(post.id) === "like", repostedIds.has(post.id), byPost.get(post.id), viewerReaction.get(post.id) ?? null, Boolean(authorFollow), bookmarkedIds.has(post.id), sharesByPost.get(post.id) ?? 0)), nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null };
}

export async function createPost(authorId: string, input: CreatePostInput) {
  const assessment = await assessContent(authorId, input.content, "post");
  const post = await prisma.$transaction(async (tx) => {
    await ensureWorkSampleCanBeShared(tx, authorId, input.workSampleId, input.visibility);
    const mentionTargets = await resolvePostMentionTargets(tx, authorId, input.content, input.mentionUserIds);
    const created = await tx.post.create({
      data: {
        authorId,
        content: input.content,
        workSampleId: input.workSampleId ?? null,
        visibility: input.visibility,
        commentsEnabled: input.commentsEnabled,
        imageUrl: input.imageUrl ?? null,
        imageUrls: input.imageUrls ?? (input.imageUrl ? [input.imageUrl] : []),
        videoUrl: input.videoUrl ?? null,
        moderationStatus: assessment.status,
        ...(mentionTargets.length ? { mentions: { createMany: { data: mentionTargets } } } : {}),
      },
      select: postSelect,
    });
    if (assessment.status === "published") {
      await notifyPostMentions(tx, { authorId, postId: created.id, content: input.content, mentionTargets });
    }
    await saveModerationCase(tx, { contentType: "post", contentId: created.id, authorId, content: input.content }, assessment);
    return created;
  });

  return formatPost(post);
}

const postDraftSelect = {
  id: true,
  userId: true,
  content: true,
  workSampleId: true,
  workSample: postWorkSampleRelation,
  visibility: true,
  imageUrl: true,
  imageUrls: true,
  videoUrl: true,
  mentionUserIds: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.PostDraftSelect;

function formatPostDraft(draft: Prisma.PostDraftGetPayload<{ select: typeof postDraftSelect }>) {
  return {
    id: draft.id,
    content: draft.content,
    workSampleId: draft.workSampleId,
    workSample: formatWorkSample(draft.workSample, draft.userId, "private"),
    visibility: draft.visibility,
    imageUrl: draft.imageUrl,
    imageUrls: draft.imageUrls,
    videoUrl: draft.videoUrl,
    mentionUserIds: draft.mentionUserIds,
    createdAt: draft.createdAt,
    updatedAt: draft.updatedAt,
  };
}

export async function listPostDrafts(userId: string) {
  const drafts = await prisma.postDraft.findMany({
    where: { userId },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    select: postDraftSelect,
  });
  return drafts.map(formatPostDraft);
}

export async function createPostDraft(userId: string, input: PostDraftPayload) {
  await ensureWorkSampleCanBeShared(prisma, userId, input.workSampleId, input.visibility);
  const draft = await prisma.postDraft.create({
    data: { userId, ...input, imageUrl: input.imageUrl ?? null, imageUrls: input.imageUrls ?? (input.imageUrl ? [input.imageUrl] : []), videoUrl: input.videoUrl ?? null },
    select: postDraftSelect,
  });
  return formatPostDraft(draft);
}

export async function updatePostDraft(userId: string, draftId: string, input: PostDraftPayload) {
  const existingDraft = await prisma.postDraft.findFirst({ where: { id: draftId, userId }, select: { id: true } });
  if (!existingDraft) throw new AppError(404, "POST_DRAFT_NOT_FOUND", "Draft not found.");
  await ensureWorkSampleCanBeShared(prisma, userId, input.workSampleId, input.visibility);
  const result = await prisma.postDraft.updateMany({
    where: { id: draftId, userId },
    data: { ...input, imageUrl: input.imageUrl ?? null, imageUrls: input.imageUrls ?? (input.imageUrl ? [input.imageUrl] : []), videoUrl: input.videoUrl ?? null },
  });
  if (result.count !== 1) throw new AppError(404, "POST_DRAFT_NOT_FOUND", "Draft not found.");
  return formatPostDraft(await prisma.postDraft.findFirstOrThrow({ where: { id: draftId, userId }, select: postDraftSelect }));
}

export async function deletePostDraft(userId: string, draftId: string) {
  const result = await prisma.postDraft.deleteMany({ where: { id: draftId, userId } });
  if (result.count !== 1) throw new AppError(404, "POST_DRAFT_NOT_FOUND", "Draft not found.");
}

export async function publishPostDraft(userId: string, draftId: string) {
  const draft = await prisma.postDraft.findFirst({ where: { id: draftId, userId }, select: postDraftSelect });
  if (!draft) throw new AppError(404, "POST_DRAFT_NOT_FOUND", "Draft not found.");
  const assessment = await assessContent(userId, draft.content, "post");
  const post = await prisma.$transaction(async (tx) => {
    await ensureWorkSampleCanBeShared(tx, userId, draft.workSampleId, draft.visibility);
    const claim = await tx.postDraft.deleteMany({ where: { id: draftId, userId, updatedAt: draft.updatedAt } });
    if (claim.count !== 1) {
      throw new AppError(409, "POST_DRAFT_CHANGED", "This draft changed while it was publishing. Review it and try again.");
    }
    const mentionTargets = await resolvePostMentionTargets(tx, userId, draft.content, draft.mentionUserIds);
    const created = await tx.post.create({
      data: {
        authorId: userId,
        content: draft.content,
        workSampleId: draft.workSampleId,
        visibility: draft.visibility,
        imageUrl: draft.imageUrl,
        imageUrls: draft.imageUrls,
        videoUrl: draft.videoUrl,
        moderationStatus: assessment.status,
        ...(mentionTargets.length ? { mentions: { createMany: { data: mentionTargets } } } : {}),
      },
      select: postSelect,
    });
    if (assessment.status === "published") {
      await notifyPostMentions(tx, { authorId: userId, postId: created.id, content: draft.content, mentionTargets });
    }
    await saveModerationCase(tx, { contentType: "post", contentId: created.id, authorId: userId, content: draft.content }, assessment);
    return created;
  });
  return formatPost(post);
}

export async function createRepost(authorId: string, postId: string, input: CreateRepostInput = { commentary: "" }) {
  const selectedPost = await findAccessiblePost(postId, { id: authorId });
  const originalPostId = selectedPost.repostOfId ?? selectedPost.id;
  const originalPost = await findAccessiblePost(originalPostId, { id: authorId });

  if (originalPost.authorId === authorId) {
    throw new AppError(400, "CANNOT_REPOST_OWN_POST", "You cannot repost your own post.");
  }

  const existing = await prisma.post.findFirst({
    where: { authorId, repostOfId: originalPostId },
    select: postSelect,
  });
  if (existing) return formatPost(existing, false, true);

  const commentary = input.commentary.trim();
  const assessment = await assessContent(authorId, commentary, "post");

  try {
    const repost = await prisma.$transaction(async (tx) => {
      const created = await tx.post.create({
        data: {
          authorId,
          repostOfId: originalPostId,
          content: commentary,
          moderationStatus: assessment.status,
        },
        select: postSelect,
      });
      await saveModerationCase(tx, { contentType: "post", contentId: created.id, authorId, content: commentary }, assessment);
      return created;
    });
    return formatPost(repost, false, true);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const raced = await prisma.post.findFirst({
        where: { authorId, repostOfId: originalPostId },
        select: postSelect,
      });
      if (raced) return formatPost(raced, false, true);
    }
    throw error;
  }
}

export async function removeRepost(authorId: string, postId: string): Promise<void> {
  const ownRepost = await prisma.post.findFirst({
    where: { authorId, repostOfId: postId },
    select: { repostOfId: true },
  });
  if (ownRepost) {
    await prisma.post.deleteMany({ where: { authorId, repostOfId: ownRepost.repostOfId } });
    return;
  }

  const selectedPost = await findAccessiblePost(postId, { id: authorId });
  const originalPostId = selectedPost.repostOfId ?? selectedPost.id;
  const removed = await prisma.post.deleteMany({
    where: { authorId, repostOfId: originalPostId },
  });
  if (removed.count !== 1) throw postNotFound();
}

export async function updatePost(
  authorId: string,
  postId: string,
  input: UpdatePostInput,
) {
  const existingPost = await prisma.post.findFirst({
    where: { id: postId, authorId, repostOfId: null },
    select: { visibility: true, workSampleId: true },
  });
  if (!existingPost) throw postNotFound();
  const nextWorkSampleId = input.workSampleId === undefined ? existingPost.workSampleId : input.workSampleId;
  await ensureWorkSampleCanBeShared(prisma, authorId, nextWorkSampleId, input.visibility ?? existingPost.visibility);

  const result = await prisma.post.updateMany({
    where: {
      id: postId,
      authorId,
    },
    data: {
      ...(input.content !== undefined ? { content: input.content } : {}),
      ...(input.workSampleId !== undefined ? { workSampleId: input.workSampleId } : {}),
      ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
      ...(input.commentsEnabled !== undefined ? { commentsEnabled: input.commentsEnabled } : {}),
      ...(input.imageUrls !== undefined
        ? { imageUrls: input.imageUrls, imageUrl: input.imageUrls[0] ?? null }
        : input.imageUrl !== undefined
          ? { imageUrl: input.imageUrl, imageUrls: input.imageUrl ? [input.imageUrl] : [] }
          : {}),
      ...(input.videoUrl !== undefined ? { videoUrl: input.videoUrl } : {}),
    },
  });

  if (result.count !== 1) {
    throw postNotFound();
  }

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: postSelect,
  });

  if (!post) {
    throw postNotFound();
  }

  return formatPost(post);
}

export async function setPostPinned(authorId: string, postId: string, pinned: boolean) {
  const result = await prisma.post.updateMany({ where: { id: postId, authorId, repostOfId: null }, data: { pinnedAt: pinned ? new Date() : null } });
  if (result.count !== 1) throw postNotFound();
  return { isPinned: pinned };
}

export async function deletePost(
  authorId: string,
  postId: string,
): Promise<void> {
  const result = await prisma.post.deleteMany({
    where: {
      id: postId,
      authorId,
    },
  });

  if (result.count !== 1) {
    throw postNotFound();
  }
}

export async function likePost(userId: string, postId: string): Promise<void> {
  const post = await findAccessiblePost(postId, { id: userId });

  await prisma.$transaction(async (tx) => {
    const previous = await tx.postLike.findUnique({ where: { postId_userId: { postId, userId } }, select: { reactionType: true } });
    await tx.postLike.upsert({ where: { postId_userId: { postId, userId } }, create: { postId, userId, reactionType: "like" }, update: { reactionType: "like" } });

    if (previous?.reactionType !== "like" && post.authorId !== userId) {
      await tx.notification.create({
        data: {
          recipientId: post.authorId,
          actorId: userId,
          type: "post_like",
          message: "liked your post.",
          resourceId: postId,
        },
      });
    }
  });
}

export async function reactToPost(userId: string, postId: string, reactionType: ReactionType): Promise<void> {
  const post = await findAccessiblePost(postId, { id: userId });
  await prisma.$transaction(async (tx) => {
    const previous = await tx.postLike.findUnique({ where: { postId_userId: { postId, userId } }, select: { reactionType: true } });
    await tx.postLike.upsert({ where: { postId_userId: { postId, userId } }, create: { postId, userId, reactionType }, update: { reactionType } });
    if (previous?.reactionType !== reactionType && post.authorId !== userId) {
      const message = reactionType === "insightful" ? "found your post insightful." : `${reactionType === "like" ? "liked" : reactionType === "love" ? "loved" : reactionType === "celebrate" ? "celebrated" : "supported"} your post.`;
      await tx.notification.create({ data: { recipientId: post.authorId, actorId: userId, type: "post_like", message, resourceId: postId } });
    }
  });
}

export async function unlikePost(
  userId: string,
  postId: string,
): Promise<void> {
  await findAccessiblePost(postId, { id: userId });

  await prisma.postLike.deleteMany({
    where: {
      postId,
      userId,
    },
  });
}

export async function listPostReactions(viewerId: string, postId: string, page: number) {
  await findAccessiblePost(postId, { id: viewerId });
  const pageSize = 20;
  const skip = (page - 1) * pageSize;
  const visibleProfileWhere: Prisma.UserWhereInput = {
    onboardedAt: { not: null },
    blocksMade: { none: { blockedId: viewerId } },
    blocksReceived: { none: { blockerId: viewerId } },
    profile: {
      is: {
        OR: [
          { visibility: { in: ["public", "members"] } },
          { userId: viewerId },
        ],
      },
    },
  };
  const rows = await prisma.postLike.findMany({
    where: { postId, user: { is: visibleProfileWhere } },
    orderBy: [{ createdAt: "desc" }, { userId: "asc" }],
    skip,
    take: pageSize + 1,
    select: {
      reactionType: true,
      createdAt: true,
      user: {
        select: {
          id: true,
          profile: { select: { displayName: true, headline: true, avatarUrl: true } },
        },
      },
    },
  });
  const hasMore = rows.length > pageSize;
  return {
    data: rows.slice(0, pageSize).flatMap((row) => row.user.profile ? [{
      userId: row.user.id,
      displayName: row.user.profile.displayName,
      headline: row.user.profile.headline,
      avatarUrl: row.user.profile.avatarUrl,
      reactionType: row.reactionType,
      createdAt: row.createdAt,
    }] : []),
    nextPage: hasMore ? page + 1 : null,
  };
}

export async function sharePostWithConnection(
  actorId: string,
  postId: string,
  input: SharePostInput,
) {
  await findAccessiblePost(postId, { id: actorId });

  const connection = await prisma.connection.findFirst({
    where: {
      status: "accepted",
      OR: [
        { userLowId: actorId, userHighId: input.recipientId },
        { userLowId: input.recipientId, userHighId: actorId },
      ],
    },
    select: { id: true },
  });

  if (!connection) {
    throw new AppError(
      404,
      "SHARE_RECIPIENT_NOT_AVAILABLE",
      "Choose one of your accepted connections.",
    );
  }

  const recipientCanView = await prisma.post.findFirst({
    where: {
      id: postId,
      moderationStatus: "published",
      AND: [
        visiblePostWhere(input.recipientId),
        {
          OR: [
            { repostOfId: null },
            {
              repostOf: {
                is: {
                  moderationStatus: "published",
                  AND: [visiblePostWhere(input.recipientId)],
                },
              },
            },
          ],
        },
      ],
    },
    select: { id: true },
  });

  if (!recipientCanView) {
    throw new AppError(
      404,
      "POST_NOT_AVAILABLE",
      "This post is not available to that connection.",
    );
  }

  return prisma.notification.create({
    data: {
      recipientId: input.recipientId,
      actorId,
      type: "post_shared",
      message: "shared a post with you.",
      resourceId: postId,
    },
    select: { id: true, recipientId: true, resourceId: true, createdAt: true },
  });
}

const MAX_COMMENT_REPLY_DEPTH = 3;

const commentSelect = {
  id: true,
  parentCommentId: true,
  content: true,
  moderationStatus: true,
  imageUrl: true,
  videoUrl: true,
  createdAt: true,
  updatedAt: true,
  authorId: true,
  author: {
    select: postAuthorSelect,
  },
  mentions: { select: { userId: true, displayName: true } },
} satisfies Prisma.PostCommentSelect;

function formatComment(
  comment: Prisma.PostCommentGetPayload<{
    select: typeof commentSelect;
  }>,
) {
  return {
    id: comment.id,
    parentCommentId: comment.parentCommentId,
    content: comment.content,
    mentions: comment.mentions,
    moderationStatus: comment.moderationStatus,
    imageUrl: comment.imageUrl,
    videoUrl: comment.videoUrl,
    createdAt: comment.createdAt.toISOString(),
    updatedAt: comment.updatedAt.toISOString(),
    author: {
      userId: comment.author.id,
      displayName: comment.author.profile?.displayName ?? "Unavailable profile",
      headline: comment.author.profile?.headline ?? null,
      avatarUrl: comment.author.profile?.avatarUrl ?? null,
    },
  };
}

export async function listComments(viewer: AuthUser, postId: string) {
  await findAccessiblePost(postId, viewer);

  const comments = await prisma.postComment.findMany({
    where: { postId, moderationStatus: "published" },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: commentSelect,
  });

  const commentIds = comments.map((comment) => comment.id);
  const [likes, viewerLikes] = commentIds.length ? await Promise.all([
    prisma.postCommentLike.groupBy({ by: ["commentId"], where: { commentId: { in: commentIds } }, _count: { _all: true } }),
    prisma.postCommentLike.findMany({ where: { commentId: { in: commentIds }, userId: viewer.id }, select: { commentId: true } }),
  ]) : [[], []];
  const counts = new Map(likes.map((row) => [row.commentId, row._count._all]));
  const likedIds = new Set(viewerLikes.map((row) => row.commentId));
  return comments.map((comment) => ({ ...formatComment(comment), likesCount: counts.get(comment.id) ?? 0, isLikedByViewer: likedIds.has(comment.id) }));
}

export async function toggleCommentLike(userId: string, postId: string, commentId: string, liked: boolean): Promise<void> {
  await findAccessiblePost(postId, { id: userId });
  const comment = await prisma.postComment.findFirst({ where: { id: commentId, postId, moderationStatus: "published" }, select: { id: true, authorId: true } });
  if (!comment) throw new AppError(404, "COMMENT_NOT_FOUND", "Comment not found.");
  if (liked) {
    const result = await prisma.postCommentLike.createMany({ data: { commentId, userId }, skipDuplicates: true });
    if (result.count && comment.authorId !== userId) {
      await prisma.notification.create({ data: { recipientId: comment.authorId, actorId: userId, type: "post_comment", message: "liked your comment.", resourceId: postId, resourceTargetId: commentId } });
    }
  } else {
    await prisma.postCommentLike.deleteMany({ where: { commentId, userId } });
  }
}

export async function createComment(
  authorId: string,
  postId: string,
  input: CreateCommentInput,
) {
  const post = await findAccessiblePost(postId, { id: authorId });
  if (!post.commentsEnabled) {
    throw new AppError(403, "POST_COMMENTS_DISABLED", "Comments are turned off for this post.");
  }
  let parentComment: { id: string; authorId: string; parentCommentId: string | null } | null = null;
  if (input.parentCommentId) {
    parentComment = await prisma.postComment.findFirst({ where: { id: input.parentCommentId, postId, moderationStatus: "published" }, select: { id: true, authorId: true, parentCommentId: true } });
    if (!parentComment) throw new AppError(404, "COMMENT_NOT_FOUND", "Comment not found.");
    let parentDepth = 0;
    let ancestorId = parentComment.parentCommentId;
    while (ancestorId) {
      const ancestor = await prisma.postComment.findFirst({
        where: { id: ancestorId, postId },
        select: { parentCommentId: true },
      });
      if (!ancestor) throw new AppError(404, "COMMENT_NOT_FOUND", "Comment not found.");
      parentDepth += 1;
      if (parentDepth >= MAX_COMMENT_REPLY_DEPTH) {
        throw new AppError(400, "COMMENT_REPLY_DEPTH_LIMIT", "Replies can be nested up to 3 levels.");
      }
      ancestorId = ancestor.parentCommentId;
    }
  }
  const assessment = await assessContent(authorId, input.content, "comment");

  const comment = await prisma.$transaction(async (tx) => {
    const mentionTargets = await resolvePostMentionTargets(tx, authorId, input.content, input.mentionUserIds);
    const createdComment = await tx.postComment.create({
      data: {
        postId,
        parentCommentId: parentComment?.id ?? null,
        authorId,
        content: input.content,
        moderationStatus: assessment.status,
        imageUrl: input.imageUrl ?? null,
        videoUrl: input.videoUrl ?? null,
        ...(mentionTargets.length ? { mentions: { createMany: { data: mentionTargets } } } : {}),
      },
      select: commentSelect,
    });

    await saveModerationCase(tx, { contentType: "comment", contentId: createdComment.id, authorId, content: input.content }, assessment);

    if (assessment.status === "published") {
      await notifyPostMentions(tx, { authorId, postId, content: input.content, mentionTargets, mentionAllConnections: input.mentionAllConnections, message: "mentioned you in a comment.", resourceTargetId: createdComment.id });
      const notificationTargets = new Map<string, string>();
      if (parentComment && parentComment.authorId !== authorId) notificationTargets.set(parentComment.authorId, "replied to your comment.");
      if (!parentComment && post.authorId !== authorId) notificationTargets.set(post.authorId, "commented on your post.");
      if (parentComment && post.authorId !== authorId && post.authorId !== parentComment.authorId) notificationTargets.set(post.authorId, "replied to a comment on your post.");
      for (const [recipientId, message] of notificationTargets) await tx.notification.create({
        data: {
          recipientId,
          actorId: authorId,
          type: "post_comment",
          message,
          resourceId: postId,
          resourceTargetId: createdComment.id,
        },
      });
    }

    return createdComment;
  });

  return formatComment(comment);
}

export async function updateComment(
  authorId: string,
  postId: string,
  commentId: string,
  input: UpdateCommentInput,
) {
  const result = await prisma.postComment.updateMany({
    where: {
      id: commentId,
      postId,
      authorId,
    },
    data: {
      ...(input.content !== undefined ? { content: input.content } : {}),
      ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
      ...(input.videoUrl !== undefined ? { videoUrl: input.videoUrl } : {}),
    },
  });

  if (result.count !== 1) {
    throw new AppError(404, "COMMENT_NOT_FOUND", "Comment not found.");
  }

  const comment = await prisma.postComment.findUnique({
    where: { id: commentId },
    select: commentSelect,
  });

  if (!comment) {
    throw new AppError(404, "COMMENT_NOT_FOUND", "Comment not found.");
  }

  return formatComment(comment);
}

export async function deleteComment(
  authorId: string,
  postId: string,
  commentId: string,
): Promise<void> {
  const result = await prisma.postComment.deleteMany({
    where: {
      id: commentId,
      postId,
      authorId,
    },
  });

  if (result.count !== 1) {
    throw new AppError(404, "COMMENT_NOT_FOUND", "Comment not found.");
  }
}

export async function reportPost(reporterId: string, postId: string, commentId: string | undefined, input: { reason: string; details?: string }) {
  const target = commentId
    ? await prisma.postComment.findFirst({ where: { id: commentId, postId }, select: { authorId: true, content: true } })
    : await prisma.post.findUnique({ where: { id: postId }, select: { authorId: true, content: true } });
  if (!target) throw new AppError(404, "CONTENT_NOT_FOUND", "Post or comment not found.");
  if (target.authorId === reporterId) throw new AppError(400, "CANNOT_REPORT_OWN_CONTENT", "You cannot report your own content.");
  const duplicate = await prisma.postReport.findFirst({ where: { reporterId, status: "pending", ...(commentId ? { commentId } : { postId }) }, select: { id: true } });
  if (duplicate) throw new AppError(409, "DUPLICATE_REPORT", "You have already reported this content.");
  await prisma.$transaction(async (tx) => {
    const report = await tx.postReport.create({ data: { reporterId, reportedUserId: target.authorId, postId: commentId ? null : postId, commentId: commentId ?? null, reason: input.reason, details: input.details || null, contentSnapshot: target.content.slice(0, 3000) }, select: { id: true } });
    await notifyAdministrators(tx, { actorId: reporterId, type: "moderation_report", message: commentId ? "A comment on a post was reported and needs review." : "A post was reported and needs review.", resourceId: report.id });
  });
}
