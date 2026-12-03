import { prisma } from "../../db/prisma";
import { AppError } from "../../utils/appError";
import { hashPassword, verifyPassword } from "./password.service";
import { hashSessionToken } from "./session.service";
import { getOwnerProfile } from "../profiles/profile.service";

export async function changeAccountPassword(userId: string, currentToken: string, currentPassword: string, newPassword: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!user) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
  if (user.passwordHash.startsWith("oauth-only$")) {
    throw new AppError(409, "PASSWORD_RESET_REQUIRED", "This account does not have a password yet. Use the password reset link to set one.");
  }
  if (!(await verifyPassword(user.passwordHash, currentPassword))) {
    throw new AppError(400, "CURRENT_PASSWORD_INCORRECT", "Your current password is incorrect.");
  }

  const passwordHash = await hashPassword(newPassword);
  const revokedSessions = await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    await tx.passwordResetToken.deleteMany({ where: { userId } });
    return tx.session.deleteMany({ where: { userId, tokenHash: { not: hashSessionToken(currentToken) } } });
  });
  return { signedOutSessions: revokedSessions.count };
}

export async function getConnectedAccounts(userId: string) {
  return prisma.authIdentity.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: { provider: true, createdAt: true },
  });
}

export async function exportAccountData(userId: string) {
  const [account, profile, connectedAccounts, sessions, posts, comments, connections, follows, likes, bookmarks, messages, blocks, notificationSettings] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, email: true, phoneNumber: true, phoneVerifiedAt: true, createdAt: true, capabilities: true } }),
    getOwnerProfile(userId),
    prisma.authIdentity.findMany({ where: { userId }, select: { provider: true, createdAt: true } }),
    prisma.session.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, select: { createdAt: true, expiresAt: true } }),
    prisma.post.findMany({ where: { authorId: userId }, orderBy: { createdAt: "desc" }, select: { id: true, content: true, imageUrl: true, videoUrl: true, moderationStatus: true, createdAt: true, updatedAt: true } }),
    prisma.postComment.findMany({ where: { authorId: userId }, orderBy: { createdAt: "desc" }, select: { id: true, postId: true, parentCommentId: true, content: true, createdAt: true, updatedAt: true } }),
    prisma.connection.findMany({ where: { OR: [{ userLowId: userId }, { userHighId: userId }] }, orderBy: { createdAt: "desc" }, select: { id: true, userLowId: true, userHighId: true, requestedById: true, status: true, createdAt: true, updatedAt: true } }),
    prisma.follow.findMany({ where: { OR: [{ followerId: userId }, { followedId: userId }] }, orderBy: { createdAt: "desc" }, select: { followerId: true, followedId: true, createdAt: true } }),
    prisma.postLike.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, select: { postId: true, reactionType: true, createdAt: true } }),
    prisma.postBookmark.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, select: { postId: true, createdAt: true } }),
    prisma.message.findMany({ where: { senderId: userId }, orderBy: { createdAt: "desc" }, select: { id: true, conversationId: true, content: true, mediaUrl: true, mediaType: true, createdAt: true, editedAt: true } }),
    prisma.userBlock.findMany({ where: { blockerId: userId }, orderBy: { createdAt: "desc" }, select: { blockedId: true, createdAt: true } }),
    prisma.notificationPreference.findUnique({ where: { userId }, select: { inAppEnabled: true, pushEnabled: true, postLikes: true, comments: true, mentions: true, messages: true, connections: true, groups: true, marketplace: true, platformUpdates: true } }),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    account,
    profile,
    connectedAccounts,
    sessionHistory: sessions,
    posts,
    comments,
    connections,
    follows,
    postReactions: likes,
    savedPosts: bookmarks,
    messagesSent: messages,
    blockedAccounts: blocks,
    notificationSettings,
  };
}
