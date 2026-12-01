-- Keep featured work in a persistent owner-controlled order.
ALTER TABLE "portfolio_projects"
  ADD COLUMN IF NOT EXISTS "featured_order" INTEGER NOT NULL DEFAULT 0;

WITH ranked_featured AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (PARTITION BY "profile_id" ORDER BY "created_at" DESC, "id" ASC) - 1 AS position
  FROM "portfolio_projects"
  WHERE "is_featured" = true
)
UPDATE "portfolio_projects" AS work
SET "featured_order" = ranked_featured.position
FROM ranked_featured
WHERE work."id" = ranked_featured."id";

CREATE INDEX IF NOT EXISTS "portfolio_projects_profile_id_is_featured_featured_order_created_at_idx"
  ON "portfolio_projects"("profile_id", "is_featured", "featured_order", "created_at");
