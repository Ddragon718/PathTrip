ALTER TABLE "users" ADD COLUMN "channel_private" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "user_blocks" (
  "blocker_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "blocked_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_blocks_pkey" PRIMARY KEY ("blocker_id", "blocked_id"),
  CONSTRAINT "user_blocks_distinct" CHECK ("blocker_id" <> "blocked_id")
);
CREATE INDEX "user_blocks_blocked_id_idx" ON "user_blocks"("blocked_id");

CREATE TABLE "social_reports" (
  "id" SERIAL PRIMARY KEY,
  "reporter_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "target_type" TEXT NOT NULL,
  "target_id" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "social_reports_reporter_id_target_type_target_id_key" ON "social_reports"("reporter_id", "target_type", "target_id");
CREATE INDEX "social_reports_target_type_target_id_idx" ON "social_reports"("target_type", "target_id");
