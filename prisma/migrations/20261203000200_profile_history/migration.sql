ALTER TABLE "users" ADD COLUMN "avatar" TEXT;
CREATE TYPE "AccountAction" AS ENUM ('LOGIN', 'PROFILE_UPDATED', 'PASSWORD_CHANGED', 'PASSWORD_RESET');
CREATE TABLE "account_events" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "action" "AccountAction" NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "account_events_user_id_created_at_id_idx" ON "account_events"("user_id", "created_at", "id");
