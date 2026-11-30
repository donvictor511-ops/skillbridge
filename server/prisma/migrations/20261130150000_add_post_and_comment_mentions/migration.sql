CREATE TABLE "post_mentions" (
    "post_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "display_name" VARCHAR(80) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_mentions_pkey" PRIMARY KEY ("post_id", "user_id")
);

CREATE INDEX "post_mentions_user_id_idx" ON "post_mentions"("user_id");

ALTER TABLE "post_mentions"
ADD CONSTRAINT "post_mentions_post_id_fkey"
FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "post_mentions"
ADD CONSTRAINT "post_mentions_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "post_comment_mentions" (
    "comment_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "display_name" VARCHAR(80) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_comment_mentions_pkey" PRIMARY KEY ("comment_id", "user_id")
);

CREATE INDEX "post_comment_mentions_user_id_idx" ON "post_comment_mentions"("user_id");

ALTER TABLE "post_comment_mentions"
ADD CONSTRAINT "post_comment_mentions_comment_id_fkey"
FOREIGN KEY ("comment_id") REFERENCES "post_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "post_comment_mentions"
ADD CONSTRAINT "post_comment_mentions_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
