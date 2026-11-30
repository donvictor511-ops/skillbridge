ALTER TABLE "posts"
ADD COLUMN "image_urls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "post_drafts"
ADD COLUMN "image_urls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

UPDATE "posts"
SET "image_urls" = ARRAY["image_url"]
WHERE "image_url" IS NOT NULL;

UPDATE "post_drafts"
SET "image_urls" = ARRAY["image_url"]
WHERE "image_url" IS NOT NULL;
