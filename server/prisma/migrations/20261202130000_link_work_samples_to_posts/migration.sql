-- Attach existing work samples to feed posts and drafts without duplicating work records.
ALTER TABLE "posts"
  ADD COLUMN "work_sample_id" UUID;

ALTER TABLE "posts"
  ADD CONSTRAINT "posts_work_sample_id_fkey"
  FOREIGN KEY ("work_sample_id") REFERENCES "portfolio_projects"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "posts_work_sample_id_idx" ON "posts"("work_sample_id");

ALTER TABLE "post_drafts"
  ADD COLUMN "work_sample_id" UUID;

ALTER TABLE "post_drafts"
  ADD CONSTRAINT "post_drafts_work_sample_id_fkey"
  FOREIGN KEY ("work_sample_id") REFERENCES "portfolio_projects"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "post_drafts_work_sample_id_idx" ON "post_drafts"("work_sample_id");
