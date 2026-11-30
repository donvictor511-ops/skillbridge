CREATE TABLE "user_mutes" (
    "muter_id" UUID NOT NULL,
    "muted_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_mutes_pkey" PRIMARY KEY ("muter_id", "muted_id")
);

CREATE INDEX "user_mutes_muted_id_idx" ON "user_mutes"("muted_id");

ALTER TABLE "user_mutes"
ADD CONSTRAINT "user_mutes_muter_id_fkey"
FOREIGN KEY ("muter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_mutes"
ADD CONSTRAINT "user_mutes_muted_id_fkey"
FOREIGN KEY ("muted_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
