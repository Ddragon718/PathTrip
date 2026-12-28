import type { PathTripClient, TripDetail } from '@pathtrip/api-client';

export const holdDelay = 330;

export function moveItem<T>(items: T[], from: number, to: number) {
  if (
    from === to ||
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    Math.min(from, to) < 0 ||
    Math.max(from, to) >= items.length
  )
    return items;
  const next = items.slice();
  next.splice(to, 0, next.splice(from, 1)[0]!);
  return next;
}

// Keep the gesture on the original view until release. Swap adjacent slots
// after crossing half their height, including when labels wrap.
export function dropIndex(heights: number[], from: number, offset: number) {
  const step = offset < 0 ? -1 : 1;
  let to = from;
  let remaining = Math.abs(offset);
  while (to + step >= 0 && to + step < heights.length) {
    const height = heights[to + step]!;
    if (remaining < height / 2) break;
    remaining -= height;
    to += step;
  }
  return to;
}

export function scrollStep(y: number, viewport: number) {
  const edge = Math.min(74, viewport / 4);
  if (edge < 1) return 0;
  const overlap = y < edge ? y - edge : Math.max(0, y - viewport + edge);
  return Math.round(10 * Math.max(-1, Math.min(1, overlap / edge)));
}

export async function savePlaceOrder(
  api: Pick<PathTripClient, 'reorderPlaces'>,
  demo: boolean,
  trip: TripDetail,
  from: number,
  to: number,
  change: (trip: TripDetail) => void
) {
  const places = moveItem(trip.places, from, to);
  if (places === trip.places) return;
  change({ ...trip, places, hasCustomOrder: true });
  try {
    if (!demo)
      await api.reorderPlaces(
        trip.id,
        trip.places.map((p) => p.id),
        places.map((p) => p.id)
      );
  } catch (error) {
    change(trip);
    throw error;
  }
}

// Preview uses sample timings, but the names and order come from this trip.
export function previewOrder(places: TripDetail['places']) {
  let totalMoveTimeMinutes = 0,
    totalDistanceMeters = 0;
  const recommendedPlaces = places.map((place, index) => {
    const minutes = [0, 31, 8, 43][index] ?? 15;
    const distance = [0, 18500, 2800, 26500][index] ?? 5000;
    totalMoveTimeMinutes += minutes;
    totalDistanceMeters += distance;
    return {
      placeId: place.id,
      name: place.name,
      visitOrder: index + 1,
      estimatedArrivalTime: new Date(
        Date.UTC(2026, 9, 24, index * 2, 30)
      ).toISOString(),
      moveTimeFromPreviousMinutes: minutes,
      distanceFromPreviousMeters: distance,
    };
  });
  return { totalMoveTimeMinutes, totalDistanceMeters, recommendedPlaces };
}
