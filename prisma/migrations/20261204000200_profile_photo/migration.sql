ALTER TABLE "users" ADD COLUMN "profile_photo" TEXT;
ALTER TABLE "users" ADD CONSTRAINT "users_one_avatar"
  CHECK ("avatar" IS NULL OR "profile_photo" IS NULL);
