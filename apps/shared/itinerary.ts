import type {
  DayPlan,
  Place,
  RouteRecommendation,
  SavedRoute,
  ScheduleChange,
  Trip,
  TripDetail,
} from '@pathtrip/api-client';

const dayMs = 86400000;
export const daysIn = (trip: Pick<Trip, 'startDate' | 'endDate'>) =>
  1 +
  Math.round((Date.parse(trip.endDate) - Date.parse(trip.startDate)) / dayMs);
export const dayDate = (trip: Trip, day: number) =>
  new Date(Date.parse(trip.startDate) + (day - 1) * dayMs)
    .toISOString()
    .slice(0, 10);
export const hhmm = (minute: number) =>
  String(Math.floor(minute / 60)).padStart(2, '0') +
  ':' +
  String(minute % 60).padStart(2, '0');
export function parseTime(value: string) {
  const m = /^([01]?\d|2[0-3]):?([0-5]\d)$/.exec(value.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
export const departure = (trip: TripDetail, day: number): DayPlan =>
  trip.days?.find((d) => d.day === day) ?? {
    day,
    startMinute: 540,
    originId: null,
  };
export const dayStart = (trip: Trip, day: number, minute: number) =>
  dayDate(trip, day) + 'T' + hhmm(minute) + ':00+09:00';
export function applySchedule(
  trip: TripDetail,
  input: ScheduleChange
): TripDetail {
  if (input.kind === 'departure') {
    const { day, startMinute, originId } = input;
    return {
      ...trip,
      days: [
        ...(trip.days ?? []).filter((d) => d.day !== day),
        { day, startMinute, originId },
      ],
    };
  }
  const ids = new Set(
    input.kind === 'assign' ? input.placeIds : [input.placeId]
  );
  return {
    ...trip,
    places: trip.places.map((p) =>
      !ids.has(p.id)
        ? p
        : {
            ...p,
            visitDay: input.day,
            ...(input.kind === 'visit'
              ? {
                  priority: input.priority,
                  stayTimeMinutes: input.stayTimeMinutes,
                  reservationMinute: input.reservationMinute,
                }
              : input.day === null
                ? { reservationMinute: null }
                : {}),
          }
    ),
  };
}
export function resizeTrip(
  trip: TripDetail,
  edit: Pick<Trip, 'title' | 'startDate' | 'endDate' | 'region'>
): TripDetail {
  const length = daysIn(edit);
  return {
    ...trip,
    ...edit,
    days: trip.days?.filter((d) => d.day <= length) ?? [],
    places: trip.places.map((p) =>
      (p.visitDay ?? 0) > length
        ? { ...p, visitDay: null, reservationMinute: null }
        : p
    ),
  };
}
// Filtered rows occupy only their previous slots. The other days never change order.
export function reorderDay(
  all: Place[],
  visible: Place[],
  from: number,
  to: number
) {
  const moved = visible.slice();
  moved.splice(to, 0, moved.splice(from, 1)[0]!);
  const ids = new Set(moved.map((p) => p.id));
  let index = 0;
  return all.map((p) => (ids.has(p.id) ? moved[index++]! : p));
}
export function orderedStops(route: SavedRoute, places: Place[]) {
  const byId = new Map(places.map((p) => [p.id, p]));
  const result = route.places
    .slice()
    .sort((a, b) => a.visitOrder - b.visitOrder)
    .map((row) => byId.get(row.placeId));
  return result.every(
    (p): p is Place => !!p && !p.locationUnavailable && !p.googlePlaceId
  )
    ? result
    : [];
}
export function timedRoute(
  route: RouteRecommendation,
  places: Place[],
  start: string,
  originId?: number | null
) {
  const byId = new Map(places.map((p) => [p.id, p]));
  const date = start.slice(0, 10);
  let at = Date.parse(start),
    stay = 0,
    waiting = 0;
  const warnings: string[] = [];
  const recommendedPlaces = route.recommendedPlaces.map((p, i) => {
    const place = byId.get(p.placeId)!;
    const earliest =
      at +
      (p.moveTimeFromPreviousSeconds ?? p.moveTimeFromPreviousMinutes * 60) *
        1000;
    const origin = i === 0 && place.id === originId;
    const booked =
      origin || place.reservationMinute == null
        ? null
        : Date.parse(date + 'T' + hhmm(place.reservationMinute) + ':00+09:00');
    if (booked !== null && earliest > booked)
      warnings.push(
        place.name +
          ' 예약 시각보다 약 ' +
          Math.ceil((earliest - booked) / 60000) +
          '분 늦어요.'
      );
    const visit = Math.max(earliest, booked ?? earliest);
    waiting += visit - earliest;
    const length = origin ? 0 : place.stayTimeMinutes;
    stay += length;
    at = visit + length * 60000;
    return { ...p, estimatedArrivalTime: new Date(visit).toISOString() };
  });
  if (new Date(at + 9 * 3600000).toISOString().slice(0, 10) !== date)
    warnings.push('자정을 넘기는 일정이에요. 다음 날 일정도 확인해 주세요.');
  return {
    route: { ...route, recommendedPlaces },
    stay,
    waiting: Math.round(waiting / 60000),
    end: new Date(at).toISOString(),
    warnings,
  };
}
