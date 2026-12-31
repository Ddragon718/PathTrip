import type { SavedRoute, Trip, TripDetail } from '@pathtrip/api-client';

type Store = typeof import('./token-store');
type Visit = Pick<
  TripDetail['places'][number],
  | 'id'
  | 'name'
  | 'address'
  | 'stayTimeMinutes'
  | 'accessNote'
  | 'visitDay'
  | 'reservationMinute'
>;
type Route = Pick<
  SavedRoute,
  'id' | 'name' | 'totalDistanceMeters' | 'totalMoveTimeMinutes'
> & {
  stops: { id: number; time: string | null }[];
};
export type OfflineTrip = Pick<
  Trip,
  'id' | 'title' | 'region' | 'startDate' | 'endDate'
> & {
  savedAt: number;
  days: NonNullable<TripDetail['days']>;
  places: Visit[];
  routes: Route[];
};
type Entry = { id: number; slot: number; parts: number };
type Index = { account: number; sessionId: string; entries: Entry[] };
const indexKey = 'pathtrip-recent-v1';
const limit = 5;
const slotKey = (slot: number) => indexKey + '-slot-' + slot;
const chunkKey = (entry: Entry, i: number) =>
  indexKey + '-' + entry.slot + '-' + i;

// Keep each Keychain value below 2 KiB, including Korean text and emoji.
function split(text: string) {
  const parts: string[] = [];
  let part = '';
  let bytes = 0;
  for (const char of text) {
    const cp = char.codePointAt(0)!;
    const length = cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4;
    if (bytes + length > 1920) {
      parts.push(part);
      part = '';
      bytes = 0;
    }
    part += char;
    bytes += length;
  }
  if (part) parts.push(part);
  return parts;
}

function snapshot(trip: TripDetail, previous?: OfflineTrip): OfflineTrip {
  const { id, title, region, startDate, endDate } = trip;
  const places: Visit[] = trip.places.map((p) => ({
    id: p.id,
    name: p.googlePlaceId ? '온라인에서 확인할 장소' : p.name,
    address: p.googlePlaceId ? null : p.address,
    accessNote: p.accessNote ?? null,
    stayTimeMinutes: p.stayTimeMinutes,
    visitDay: p.visitDay ?? null,
    reservationMinute: p.reservationMinute ?? null,
  }));
  const ids = new Set(places.map((place) => place.id));
  return {
    id,
    title,
    region,
    startDate,
    endDate,
    places,
    savedAt: Date.now(),
    days: (trip.days ?? []).map(({ day, startMinute, originId }) => ({
      day,
      startMinute,
      originId,
    })),
    routes:
      previous?.routes.filter((r) => r.stops.every((s) => ids.has(s.id))) ?? [],
  };
}

export function createOfflineTrips(store: Store, tokenKey: string) {
  let pending = Promise.resolve();
  let active: number | null = null;
  // Serialize logout, account changes, removals and writes. Cache I/O must
  // never prevent a login or a server-side operation from succeeding.
  function queue<T>(work: () => Promise<T>, fallback: T) {
    const result = pending.then(work).catch(() => fallback);
    pending = result.then(() => undefined);
    return result;
  }
  async function sessionId(): Promise<string | null> {
    const token = await store.getItemAsync(tokenKey);
    if (!token?.startsWith('{')) return null;
    const id = JSON.parse(token).sessionId;
    return typeof id === 'string' && id ? id : null;
  }
  async function index(): Promise<Index | null> {
    const raw = await store.getItemAsync(indexKey);
    return raw ? JSON.parse(raw) : null;
  }
  async function erase(slot: number) {
    const key = slotKey(slot);
    const info = await store.getItemAsync(key);
    if (!info) return;
    const entry: Entry = JSON.parse(info);
    for (let i = 0; i < entry.parts; i++)
      await store.deleteItemAsync(chunkKey(entry, i));
    await store.deleteItemAsync(key);
  }
  async function read(entry: Entry): Promise<OfflineTrip | undefined> {
    let json = '';
    for (let i = 0; i < entry.parts; i++) {
      const part = await store.getItemAsync(chunkKey(entry, i));
      if (part == null) return;
      json += part;
    }
    try {
      const trip: OfflineTrip = JSON.parse(json);
      if (
        trip.id === entry.id &&
        Array.isArray(trip.places) &&
        Array.isArray(trip.routes)
      )
        return trip;
    } catch {
      // A partial item should not hide the other trips.
    }
  }
  async function replace(old: Index | null, next: Index | null) {
    if (next) await store.setItemAsync(indexKey, JSON.stringify(next));
    else await store.deleteItemAsync(indexKey);
    for (const entry of old?.entries ?? []) {
      if (!next?.entries.includes(entry)) await erase(entry.slot);
    }
  }
  function update(
    account: number,
    id: number,
    change: (old?: OfflineTrip) => OfflineTrip | undefined
  ) {
    return queue(async () => {
      if (active !== account) return;
      const cache = await index();
      if (
        !cache ||
        cache.account !== account ||
        cache.sessionId !== (await sessionId())
      )
        return;
      const current = cache.entries.find((item) => item.id === id);
      const next = change(current && (await read(current)));
      const entries = cache.entries.filter((item) => item.id !== id);
      if (next) {
        const parts = split(JSON.stringify(next));
        let slot = 0;
        while (cache.entries.some((item) => item.slot === slot)) slot++;
        const entry = { id, slot, parts: parts.length };
        try {
          // A process exit between writing chunks and publishing the index
          // must not leave untracked data behind after logout.
          await erase(slot);
          await store.setItemAsync(slotKey(slot), JSON.stringify(entry));
          for (const [i, part] of parts.entries())
            await store.setItemAsync(chunkKey(entry, i), part);
        } catch {
          await erase(slot);
          return;
        }
        entries.unshift(entry);
      }
      await replace(cache, { ...cache, entries: entries.slice(0, limit) });
    }, undefined);
  }
  return {
    bind(account: number, trips: Trip[], partial = false) {
      active = account;
      return queue(async () => {
        const id = await sessionId();
        const old = await index();
        const ids = new Set(trips.map((t) => t.id));
        const entries =
          old?.sessionId === id && old.account === account
            ? old.entries.filter((e) => partial || ids.has(e.id))
            : [];
        await replace(old, id ? { account, sessionId: id, entries } : null);
      }, undefined);
    },
    clear() {
      active = null;
      return queue(async () => {
        await store.deleteItemAsync(indexKey);
        await Promise.all(
          Array.from({ length: limit + 1 }, (_, slot) => erase(slot))
        );
      }, undefined);
    },
    recent(account?: number) {
      return queue(async () => {
        const cache = await index();
        if (
          !cache ||
          (account !== undefined && cache.account !== account) ||
          cache.sessionId !== (await sessionId())
        )
          return [];
        const trips = await Promise.all(cache.entries.map(read));
        return trips.filter((t): t is OfflineTrip => !!t);
      }, []);
    },
    remember(account: number, trip: TripDetail) {
      return update(account, trip.id, (old) => snapshot(trip, old));
    },
    remove(account: number, id: number) {
      return update(account, id, () => undefined);
    },
    routes(account: number, id: number, routes: SavedRoute[]) {
      return update(
        account,
        id,
        (old) =>
          old && {
            ...old,
            routes: routes.map((r) => ({
              id: r.id,
              name: r.name,
              totalMoveTimeMinutes: r.totalMoveTimeMinutes,
              totalDistanceMeters: r.totalDistanceMeters,
              stops: r.places
                .slice()
                .sort((a, b) => a.visitOrder - b.visitOrder)
                .map((p) => ({
                  id: p.placeId,
                  time: p.estimatedArrivalTime,
                })),
            })),
          }
      );
    },
  };
}
