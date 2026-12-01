-- Expand existing portfolio projects into general, privacy-aware work samples.
-- Existing rows stay intact and receive the safe defaults: project type and
-- members-only visibility. No user work is exposed by this migration.
DO $$ BEGIN
  CREATE TYPE "work_sample_type" AS ENUM (
    'project', 'design', 'writing', 'marketing_campaign', 'product',
    'service', 'video_media', 'case_study', 'achievement', 'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "portfolio_projects"
  ADD COLUMN IF NOT EXISTS "work_type" "work_sample_type" NOT NULL DEFAULT 'project',
  ADD COLUMN IF NOT EXISTS "professional_field" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "role" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "completed_at" DATE,
  ADD COLUMN IF NOT EXISTS "outcome" VARCHAR(1000),
  ADD COLUMN IF NOT EXISTS "repository_url" VARCHAR(2048),
  ADD COLUMN IF NOT EXISTS "visibility" "profile_visibility" NOT NULL DEFAULT 'members',
  ADD COLUMN IF NOT EXISTS "is_featured" BOOLEAN NOT NULL DEFAULT false;

-- Preserve the previous visibility of existing portfolio entries by matching
-- each sample to its profile's current visibility setting.
UPDATE "portfolio_projects" AS work
SET "visibility" = profile."visibility"
FROM "profiles" AS profile
WHERE work."profile_id" = profile."id";

CREATE INDEX IF NOT EXISTS "portfolio_projects_profile_id_is_featured_created_at_idx"
  ON "portfolio_projects"("profile_id", "is_featured", "created_at");
CREATE INDEX IF NOT EXISTS "portfolio_projects_work_type_visibility_idx"
  ON "portfolio_projects"("work_type", "visibility");
CREATE INDEX IF NOT EXISTS "portfolio_projects_profile_id_visibility_is_featured_created_at_idx"
  ON "portfolio_projects"("profile_id", "visibility", "is_featured", "created_at");
