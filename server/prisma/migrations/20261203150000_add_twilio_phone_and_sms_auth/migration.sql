ALTER TABLE "users"
  ADD COLUMN "phone_number" VARCHAR(20),
  ADD COLUMN "phone_verified_at" TIMESTAMP(3);

CREATE UNIQUE INDEX "users_phone_number_key" ON "users"("phone_number");

ALTER TABLE "password_reset_tokens"
  ADD COLUMN "channel" VARCHAR(16) NOT NULL DEFAULT 'email',
  ADD COLUMN "code_hash" TEXT,
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "email_change_tokens"
  ADD COLUMN "channel" VARCHAR(16) NOT NULL DEFAULT 'email',
  ADD COLUMN "code_hash" TEXT,
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "phone_verifications" (
    "user_id" UUID NOT NULL,
    "phone_number" VARCHAR(20) NOT NULL,
    "code_hash" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "phone_verifications_pkey" PRIMARY KEY ("user_id")
);

ALTER TABLE "phone_verifications"
ADD CONSTRAINT "phone_verifications_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_two_factors"
  ADD COLUMN "method" VARCHAR(24) NOT NULL DEFAULT 'authenticator',
  ADD COLUMN "phone_number" VARCHAR(20),
  ADD COLUMN "pending_phone_number" VARCHAR(20),
  ADD COLUMN "pending_sms_code_hash" TEXT,
  ADD COLUMN "pending_sms_expires_at" TIMESTAMP(3),
  ADD COLUMN "pending_sms_attempts" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "two_factor_login_challenges"
  ADD COLUMN "sms_code_hash" TEXT,
  ADD COLUMN "sms_code_attempts" INTEGER NOT NULL DEFAULT 0;
