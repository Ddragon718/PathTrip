import type { Place, PlaceCategory, Trip } from '@pathtrip/api-client';

export function findTrips(trips: Trip[], query: string): Trip[] {
  const clean = (s: string) =>
    s.normalize('NFC').toLowerCase().replace(/\s/g, '');
  const needle = clean(query);
  if (!needle) return trips;
  return trips.filter(
    (t) => clean(t.title).includes(needle) || clean(t.region).includes(needle)
  );
}

export function canMap(place: Place): boolean {
  return (
    !place.googlePlaceId &&
    !place.locationUnavailable &&
    Number.isFinite(place.latitude) &&
    Math.abs(place.latitude) <= 90 &&
    Number.isFinite(place.longitude) &&
    Math.abs(place.longitude) <= 180
  );
}

// Only numbered, visible pins are counted. Never send Google-only locations
// to the domestic map, even when filtering older saved trips.
export function mapStops(places: Place[], filter: PlaceCategory | null) {
  return places.filter((p) => canMap(p) && (!filter || p.category === filter));
}
