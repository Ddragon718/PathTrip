import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import type { HistoryEntry, HistoryQuery } from './user.validator.js';

const retention = 30 * 24 * 60 * 60 * 1000;
const visibleTravel = (userId: number): Prisma.TravelEventWhereInput => ({
  trip: { userId, deletedAt: null },
  AND: [
    { OR: [{ placeId: null }, { place: { deletedAt: null } }] },
    { OR: [{ routeId: null }, { route: { deletedAt: null } }] },
  ],
});

export async function listHistory(
  userId: number,
  { kind, page, trash }: HistoryQuery,
  size: number
) {
  const pagination = {
    skip: (page - 1) * size,
    take: size + 1,
    orderBy: [{ createdAt: 'desc' as const }, { id: 'desc' as const }],
  };
  const purgeAt = trash ? { gt: new Date() } : null;
  const fields = { id: true, createdAt: true, purgeAt: trash } as const;
  if (kind === 'account')
    return prisma.accountEvent.findMany({
      where: { userId, purgeAt },
      select: { ...fields, action: true },
      ...pagination,
    });
  const rows = await prisma.travelEvent.findMany({
    where: { ...visibleTravel(userId), purgeAt },
    select: {
      ...fields,
      tripId: true,
      trip: { select: { title: true } },
      place: { select: { name: true } },
      route: { select: { name: true } },
    },
    ...pagination,
  });
  return rows.map(({ trip, place, route, ...event }) => ({
    ...event,
    action: place ? 'PLACE' : route ? 'ROUTE' : 'TRIP',
    title: place
      ? place.name
      : route
        ? (route.name ?? '추천 동선')
        : trip.title,
    tripTitle: trip.title,
  }));
}

// Check ownership, state and expiry in the same write. Deleting twice must not
// extend the deadline, and an expired entry must never be recoverable.
export async function moveHistory(
  userId: number,
  { kind, id }: HistoryEntry,
  restore: boolean
) {
  const now = new Date();
  const where = { id, purgeAt: restore ? { gt: now } : null };
  const data = {
    purgeAt: restore ? null : new Date(now.getTime() + retention),
  };
  const result =
    kind === 'account'
      ? await prisma.accountEvent.updateMany({
          where: { ...where, userId },
          data,
        })
      : await prisma.travelEvent.updateMany({
          where: { ...where, ...visibleTravel(userId) },
          data,
        });
  return result.count === 1 ? data : null;
}

export function purgeExpiredHistory() {
  const where = { purgeAt: { lte: new Date() } };
  return prisma.$transaction([
    prisma.travelEvent.deleteMany({ where }),
    prisma.accountEvent.deleteMany({ where }),
  ]);
}

export function startHistoryCleanup() {
  let running = false;
  async function cleanup() {
    if (running) return;
    running = true;
    try {
      await purgeExpiredHistory();
    } catch {
      console.error('활동 기록 영구 삭제 실패. 1분 후 다시 시도합니다.');
    } finally {
      running = false;
    }
  }
  void cleanup();
  const timer = setInterval(cleanup, 60_000);
  timer.unref();
  return () => clearInterval(timer);
}
