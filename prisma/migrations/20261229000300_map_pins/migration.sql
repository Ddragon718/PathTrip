ALTER TABLE "places"
  ADD COLUMN "is_map_pin" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "access_note" TEXT;
