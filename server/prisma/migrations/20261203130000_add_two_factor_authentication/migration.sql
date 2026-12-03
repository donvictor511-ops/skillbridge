CREATE TABLE "user_two_factors" (
    "user_id" UUID NOT NULL,
    "secret_encrypted" TEXT,
    "pending_secret_encrypted" TEXT,
    "pending_expires_at" TIMESTAMP(3),
    "enabled_at" TIMESTAMP(3),
    "last_accepted_step" BIGINT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_two_factors_pkey" PRIMARY KEY ("user_id")
);

CREATE TABLE "two_factor_recovery_codes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "code_hash" TEXT NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "two_factor_recovery_codes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "two_factor_login_challenges" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "two_factor_login_challenges_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "two_factor_recovery_codes_code_hash_key" ON "two_factor_recovery_codes"("code_hash");
CREATE INDEX "two_factor_recovery_codes_user_id_used_at_idx" ON "two_factor_recovery_codes"("user_id", "used_at");
CREATE UNIQUE INDEX "two_factor_login_challenges_user_id_key" ON "two_factor_login_challenges"("user_id");
CREATE UNIQUE INDEX "two_factor_login_challenges_token_hash_key" ON "two_factor_login_challenges"("token_hash");
CREATE INDEX "two_factor_login_challenges_expires_at_idx" ON "two_factor_login_challenges"("expires_at");

ALTER TABLE "user_two_factors"
ADD CONSTRAINT "user_two_factors_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "two_factor_recovery_codes"
ADD CONSTRAINT "two_factor_recovery_codes_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "user_two_factors"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "two_factor_login_challenges"
ADD CONSTRAINT "two_factor_login_challenges_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
