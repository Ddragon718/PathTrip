import { prisma } from '../../lib/prisma.js';
import type { ProfileInput } from './user.validator.js';

const profileFields = {
  id: true,
  email: true,
  nickname: true,
  avatar: true,
  profilePhoto: true,
  role: true,
} as const;

type TravelEvent = {
  id: number;
  action: 'TRIP' | 'PLACE' | 'ROUTE';
  title: string;
  tripTitle: string;
  tripId: number;
  createdAt: Date;
};

export const userRepository = {
  findById(id: number) {
    return prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: profileFields,
    });
  },

  credentials(id: number) {
    return prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { passwordHash: true, sessionVersion: true },
    });
  },

  updateProfile(id: number, { nickname, avatar, profilePhoto }: ProfileInput) {
    return prisma.user.update({
      where: { id, deletedAt: null },
      data: {
        nickname,
        avatar,
        ...(profilePhoto === undefined ? {} : { profilePhoto }),
        accountEvents: { create: { action: 'PROFILE_UPDATED' } },
      },
      select: profileFields,
    });
  },

  accountHistory(userId: number, skip: number, take: number) {
    return prisma.accountEvent.findMany({
      where: { userId },
      select: { id: true, action: true, createdAt: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take,
    });
  },

  travelHistory(userId: number, skip: number, take: number) {
    // Derive older entries from saved data. Deleted items never appear in this feed.
    return prisma.$queryRaw<TravelEvent[]>`
      WITH mine AS (
        SELECT id, title, created_at FROM trips WHERE user_id = ${userId} AND deleted_at IS NULL
      )
      SELECT id, 'TRIP' AS action, title, title AS "tripTitle", id AS "tripId", created_at AS "createdAt" FROM mine
      UNION ALL
      SELECT p.id, 'PLACE', p.name, t.title, t.id, p.created_at
      FROM places p JOIN mine t ON t.id=p.trip_id WHERE p.deleted_at IS NULL
      UNION ALL
      SELECT r.id, 'ROUTE', COALESCE(r.name, '추천 동선'), t.title, t.id, r.created_at
      FROM routes r JOIN mine t ON t.id=r.trip_id WHERE r.deleted_at IS NULL
      ORDER BY "createdAt" DESC, action, id DESC LIMIT ${take} OFFSET ${skip}`;
  },
};
