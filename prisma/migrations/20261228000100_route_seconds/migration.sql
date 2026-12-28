-- Existing minute-based estimates have no known sub-minute precision.
ALTER TABLE "routes" ADD COLUMN "transport_type" TEXT,
    ADD COLUMN "total_move_time_seconds" INTEGER;
ALTER TABLE "route_places" ADD COLUMN "move_time_from_previous_seconds" INTEGER;
