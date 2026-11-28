import assert from "node:assert/strict";
import test from "node:test";
import { visiblePostWhere } from "./postVisibility";

test("anonymous visitors can only see public posts from public profiles", () => {
  assert.deepEqual(visiblePostWhere(), {
    visibility: "public",
    author: { is: { profile: { is: { visibility: "public" } } } },
  });
});

test("members see their own posts and public posts unless blocked", () => {
  const query = visiblePostWhere("viewer-id");
  assert.ok("OR" in query && Array.isArray(query.OR));
  assert.deepEqual(query.OR[0], { authorId: "viewer-id" });
  assert.deepEqual(query.OR[1], {
    AND: [
      { visibility: "public" },
      {
        author: {
          is: {
            profile: { is: { visibility: { in: ["public", "members"] } } },
            blocksMade: { none: { blockedId: "viewer-id" } },
            blocksReceived: { none: { blockerId: "viewer-id" } },
          },
        },
      },
    ],
  });
});

test("connections-only posts require an accepted connection and neither user blocked the other", () => {
  const query = visiblePostWhere("viewer-id");
  assert.ok("OR" in query && Array.isArray(query.OR));
  assert.deepEqual(query.OR[2], {
    AND: [
      { visibility: "connections" },
      {
        author: {
          is: {
            profile: { is: { visibility: { in: ["public", "members"] } } },
            blocksMade: { none: { blockedId: "viewer-id" } },
            blocksReceived: { none: { blockerId: "viewer-id" } },
            OR: [
              { connectionsLow: { some: { userHighId: "viewer-id", status: "accepted" } } },
              { connectionsHigh: { some: { userLowId: "viewer-id", status: "accepted" } } },
            ],
          },
        },
      },
    ],
  });
  assert.equal(query.OR.some((branch) => JSON.stringify(branch).includes('"private"')), false);
});
