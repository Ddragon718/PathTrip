-- AlterTable
ALTER TABLE "users" ADD COLUMN     "creator_bio" TEXT;

-- CreateTable
CREATE TABLE "creator_follows" (
    "id" SERIAL NOT NULL,
    "follower_id" INTEGER NOT NULL,
    "creator_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_follows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_posts" (
    "id" SERIAL NOT NULL,
    "author_id" INTEGER NOT NULL,
    "trip_id" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "stops" TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_posts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "creator_follows_creator_id_id_idx" ON "creator_follows"("creator_id", "id");

-- CreateIndex
CREATE INDEX "creator_follows_follower_id_id_idx" ON "creator_follows"("follower_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "creator_follows_follower_id_creator_id_key" ON "creator_follows"("follower_id", "creator_id");

-- CreateIndex
CREATE INDEX "creator_posts_author_id_id_idx" ON "creator_posts"("author_id", "id");

-- CreateIndex
CREATE INDEX "creator_posts_trip_id_idx" ON "creator_posts"("trip_id");

-- AddForeignKey
ALTER TABLE "creator_follows" ADD CONSTRAINT "creator_follows_follower_id_fkey" FOREIGN KEY ("follower_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_follows" ADD CONSTRAINT "creator_follows_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_posts" ADD CONSTRAINT "creator_posts_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_posts" ADD CONSTRAINT "creator_posts_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "creator_follows" ADD CONSTRAINT "creator_no_self_follow" CHECK ("creator_id" <> "follower_id");
ALTER TABLE "creator_posts" ALTER COLUMN "stops" SET NOT NULL;
