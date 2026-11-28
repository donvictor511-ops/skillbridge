import type { Prisma } from "../../generated/prisma/client";

export function visiblePostWhere(viewerId?: string): Prisma.PostWhereInput {
  if (!viewerId) {
    return {
      visibility: "public",
      author: { is: { profile: { is: { visibility: "public" } } } },
    };
  }

  const visibleAuthor: Prisma.UserWhereInput = {
    profile: { is: { visibility: { in: ["public", "members"] } } },
    blocksMade: { none: { blockedId: viewerId } },
    blocksReceived: { none: { blockerId: viewerId } },
  };
  const connectedAuthor: Prisma.UserWhereInput = {
    ...visibleAuthor,
    OR: [
      { connectionsLow: { some: { userHighId: viewerId, status: "accepted" } } },
      { connectionsHigh: { some: { userLowId: viewerId, status: "accepted" } } },
    ],
  };

  return {
    OR: [
      { authorId: viewerId },
      { AND: [{ visibility: "public" }, { author: { is: visibleAuthor } }] },
      { AND: [{ visibility: "connections" }, { author: { is: connectedAuthor } }] },
    ],
  };
}
