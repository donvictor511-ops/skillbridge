CREATE TYPE "post_visibility" AS ENUM ('public', 'connections', 'private');

ALTER TABLE "posts"
ADD COLUMN "visibility" "post_visibility" NOT NULL DEFAULT 'public';

CREATE INDEX "posts_visibility_created_at_idx"
ON "posts"("visibility", "created_at");
