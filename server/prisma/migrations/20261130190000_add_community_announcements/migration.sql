ALTER TABLE "community_posts"
ADD COLUMN "is_announcement" BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX "community_posts_community_id_is_announcement_created_at_idx"
ON "community_posts"("community_id", "is_announcement", "created_at");
