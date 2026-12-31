ALTER TABLE "creator_posts" ADD COLUMN "removed_at" TIMESTAMP(3);
ALTER TABLE "social_reports" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "resolved_at" TIMESTAMP(3),
  ADD CONSTRAINT "social_reports_status" CHECK ("status" IN ('PENDING','REMOVED','DISMISSED'));
CREATE INDEX "social_reports_status_id_idx" ON "social_reports"("status","id");
