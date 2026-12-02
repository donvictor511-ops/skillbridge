-- Attach existing profile work samples to conversation messages without duplicating work records.
ALTER TABLE "messages"
  ADD COLUMN "work_sample_id" UUID;

ALTER TABLE "messages"
  ADD CONSTRAINT "messages_work_sample_id_fkey"
  FOREIGN KEY ("work_sample_id") REFERENCES "portfolio_projects"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "messages_work_sample_id_idx" ON "messages"("work_sample_id");
