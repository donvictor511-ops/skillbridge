CREATE TYPE "community_visibility" AS ENUM ('public', 'private');

ALTER TABLE "communities"
ADD COLUMN "visibility" "community_visibility" NOT NULL DEFAULT 'public';

CREATE INDEX "communities_visibility_updated_at_idx"
ON "communities"("visibility", "updated_at");
