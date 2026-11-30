import { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../db/prisma";

export interface TrendingHashtag {
  tag: string;
  postCount: number;
}

export async function getTrendingHashtags(viewerId: string): Promise<TrendingHashtag[]> {
  return prisma.$queryRaw<TrendingHashtag[]>(Prisma.sql`
    SELECT lower((tag_match)[2]) AS tag, COUNT(DISTINCT p.id)::int AS "postCount"
    FROM posts p
    JOIN profiles profile ON profile.user_id = p.author_id
    CROSS JOIN LATERAL regexp_matches(p.content, '(^|[^[:alnum:]_])#([[:alnum:]_]{2,})', 'g') AS tag_match
    WHERE p.created_at >= now() - interval '7 days'
      AND p.moderation_status = 'published'
      AND p.visibility = 'public'
      AND profile.visibility = 'public'
      AND NOT EXISTS (
        SELECT 1 FROM user_blocks b
        WHERE (b.blocker_id = ${viewerId} AND b.blocked_id = p.author_id)
           OR (b.blocker_id = p.author_id AND b.blocked_id = ${viewerId})
      )
      AND NOT EXISTS (
        SELECT 1 FROM user_mutes m
        WHERE m.muter_id = ${viewerId} AND m.muted_id = p.author_id
      )
    GROUP BY lower((tag_match)[2])
    ORDER BY COUNT(DISTINCT p.id) DESC, lower((tag_match)[2]) ASC
    LIMIT 8
  `);
}
