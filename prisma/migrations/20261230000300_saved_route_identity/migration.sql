ALTER TABLE "routes" ADD COLUMN "snapshot_key" VARCHAR(64);
CREATE UNIQUE INDEX "routes_trip_id_snapshot_key_key" ON "routes" ("trip_id", "snapshot_key");
