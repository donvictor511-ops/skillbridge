CREATE TABLE "email_change_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "new_email" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_change_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "email_change_tokens_token_hash_key" ON "email_change_tokens"("token_hash");
CREATE UNIQUE INDEX "email_change_tokens_user_id_key" ON "email_change_tokens"("user_id");
CREATE INDEX "email_change_tokens_user_id_created_at_idx" ON "email_change_tokens"("user_id", "created_at");
CREATE INDEX "email_change_tokens_new_email_idx" ON "email_change_tokens"("new_email");

ALTER TABLE "email_change_tokens"
ADD CONSTRAINT "email_change_tokens_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
