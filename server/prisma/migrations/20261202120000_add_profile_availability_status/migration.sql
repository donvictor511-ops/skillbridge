-- Optional professional availability setting for profiles and discovery.
CREATE TYPE "AvailabilityStatus" AS ENUM ('available', 'selectively_available', 'not_available');

ALTER TABLE "profiles"
  ADD COLUMN "availability_status" "AvailabilityStatus";

CREATE INDEX IF NOT EXISTS "profiles_visibility_availability_status_updated_at_idx"
  ON "profiles"("visibility", "availability_status", "updated_at");
