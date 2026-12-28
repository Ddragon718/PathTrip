ALTER TABLE "users"
    ADD COLUMN "session_version" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "id_reminder_sent_at" TIMESTAMP(3),
    ADD COLUMN "reset_digest" TEXT,
    ADD COLUMN "reset_expires_at" TIMESTAMP(3),
    ADD COLUMN "reset_attempts" INTEGER NOT NULL DEFAULT 0;
