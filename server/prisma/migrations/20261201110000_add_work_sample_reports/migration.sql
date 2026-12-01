-- Connect existing moderation reports to a specific work sample. Report notes
-- retain a small title/link snapshot so moderation history stays useful if
-- the reported sample is later removed.
ALTER TABLE "user_reports"
  ADD COLUMN IF NOT EXISTS "work_sample_id" UUID;

ALTER TABLE "user_reports"
  ADD COLUMN IF NOT EXISTS "target_kind" VARCHAR(30) NOT NULL DEFAULT 'user';

CREATE INDEX IF NOT EXISTS "user_reports_work_sample_id_created_at_idx"
  ON "user_reports"("work_sample_id", "created_at");

DO $$ BEGIN
  ALTER TABLE "user_reports"
    ADD CONSTRAINT "user_reports_work_sample_id_fkey"
    FOREIGN KEY ("work_sample_id") REFERENCES "portfolio_projects"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
