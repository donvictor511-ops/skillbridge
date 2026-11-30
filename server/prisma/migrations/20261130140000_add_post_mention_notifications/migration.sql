ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'post_mention';

ALTER TABLE "post_drafts"
ADD COLUMN "mention_user_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[];
