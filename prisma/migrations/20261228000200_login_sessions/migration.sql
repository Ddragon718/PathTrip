CREATE TABLE "login_sessions" (
    "id" UUID NOT NULL,
    "user_id" INTEGER NOT NULL,
    "session_version" INTEGER NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "login_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "login_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "login_sessions_token_hash_key" ON "login_sessions"("token_hash");
CREATE INDEX "login_sessions_user_id_idx" ON "login_sessions"("user_id");
CREATE INDEX "login_sessions_expires_at_idx" ON "login_sessions"("expires_at");
