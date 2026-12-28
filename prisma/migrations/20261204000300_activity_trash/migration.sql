BEGIN;
ALTER TABLE account_events ADD COLUMN purge_at TIMESTAMP(3);
CREATE INDEX account_events_purge_at_idx ON account_events(purge_at);

-- No duplicate names, addresses or coordinates. A missing event stays missing.
CREATE TABLE travel_events (
  id SERIAL PRIMARY KEY,
  trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE ON UPDATE CASCADE,
  place_id INTEGER REFERENCES places(id) ON DELETE CASCADE ON UPDATE CASCADE,
  route_id INTEGER REFERENCES routes(id) ON DELETE CASCADE ON UPDATE CASCADE,
  created_at TIMESTAMP(3) NOT NULL,
  purge_at TIMESTAMP(3),
  CHECK (place_id IS NULL OR route_id IS NULL)
);
CREATE UNIQUE INDEX travel_events_place_id_key ON travel_events(place_id);
CREATE UNIQUE INDEX travel_events_route_id_key ON travel_events(route_id);
CREATE UNIQUE INDEX travel_events_trip_only ON travel_events(trip_id) WHERE place_id IS NULL AND route_id IS NULL;
CREATE INDEX travel_events_trip_id_created_at_id_idx ON travel_events(trip_id,created_at,id);
CREATE INDEX travel_events_purge_at_idx ON travel_events(purge_at);

-- Record all inserts, including nested writes, in the source transaction.
CREATE FUNCTION record_travel_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.deleted_at IS NOT NULL THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'trips' THEN
    INSERT INTO travel_events(trip_id,created_at) VALUES (NEW.id,NEW.created_at);
  ELSIF TG_TABLE_NAME = 'places' THEN
    INSERT INTO travel_events(trip_id,place_id,created_at) VALUES (NEW.trip_id,NEW.id,NEW.created_at);
  ELSE
    INSERT INTO travel_events(trip_id,route_id,created_at) VALUES (NEW.trip_id,NEW.id,NEW.created_at);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trip_activity AFTER INSERT ON trips FOR EACH ROW EXECUTE FUNCTION record_travel_event();
CREATE TRIGGER place_activity AFTER INSERT ON places FOR EACH ROW EXECUTE FUNCTION record_travel_event();
CREATE TRIGGER route_activity AFTER INSERT ON routes FOR EACH ROW EXECUTE FUNCTION record_travel_event();

-- Import the existing feed once while the triggers' write locks are held.
INSERT INTO travel_events(trip_id,place_id,route_id,created_at)
  SELECT id, NULL::INTEGER, NULL::INTEGER, created_at FROM trips WHERE deleted_at IS NULL
  UNION ALL
  SELECT p.trip_id,p.id,NULL,p.created_at FROM places p JOIN trips t ON t.id=p.trip_id
    WHERE p.deleted_at IS NULL AND t.deleted_at IS NULL
  UNION ALL
  SELECT r.trip_id,NULL,r.id,r.created_at FROM routes r JOIN trips t ON t.id=r.trip_id
    WHERE r.deleted_at IS NULL AND t.deleted_at IS NULL;
COMMIT;
