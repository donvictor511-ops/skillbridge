CREATE TABLE "post_drafts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "content" VARCHAR(3000) NOT NULL DEFAULT '',
    "visibility" "post_visibility" NOT NULL DEFAULT 'public',
    "image_url" VARCHAR(2048),
    "video_url" VARCHAR(2048),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "post_drafts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "post_drafts_user_id_updated_at_idx"
ON "post_drafts"("user_id", "updated_at");

ALTER TABLE "post_drafts"
ADD CONSTRAINT "post_drafts_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
