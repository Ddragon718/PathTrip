CREATE TABLE "neighborhoods" ("id" TEXT PRIMARY KEY, "label" TEXT NOT NULL);
ALTER TABLE "users" ADD COLUMN "home_region_id" TEXT REFERENCES "neighborhoods"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE TABLE "community_questions" (
 "id" SERIAL PRIMARY KEY,
 "region_id" TEXT NOT NULL REFERENCES "neighborhoods"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "body" TEXT NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "deleted_at" TIMESTAMP(3)
);
CREATE INDEX "community_questions_region_id_id_idx" ON "community_questions"("region_id", "id");
CREATE TABLE "community_answers" (
 "id" SERIAL PRIMARY KEY,
 "question_id" INTEGER NOT NULL REFERENCES "community_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "body" TEXT NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "deleted_at" TIMESTAMP(3)
);
CREATE INDEX "community_answers_question_id_id_idx" ON "community_answers"("question_id", "id");
