ALTER TABLE "places" ADD COLUMN "visit_day" INTEGER CHECK ("visit_day" > 0),
 ADD COLUMN "reservation_minute" INTEGER CHECK ("reservation_minute" BETWEEN 0 AND 1439);
CREATE TABLE "trip_days" (
 "trip_id" INTEGER NOT NULL REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "day" INTEGER NOT NULL CHECK ("day" > 0),
 "start_minute" INTEGER NOT NULL CHECK ("start_minute" BETWEEN 0 AND 1439),
 "origin_id" INTEGER REFERENCES "places"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 PRIMARY KEY ("trip_id", "day")
);
