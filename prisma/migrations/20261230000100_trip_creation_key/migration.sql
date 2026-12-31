ALTER TABLE "trips" ADD COLUMN "create_request_id" VARCHAR(64);

-- The nullable key leaves older clients and previously created trips unchanged.
CREATE UNIQUE INDEX "trips_user_id_create_request_id_key"
  ON "trips"("user_id", "create_request_id");
