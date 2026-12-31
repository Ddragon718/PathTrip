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

  async deleteAccount(id: number, sessionVersion: number) {
    return prisma.$transaction(async (tx) => {
      // RoutePlace restricts place deletion. Remove linked routes before cascading trips.
      const where = { id, sessionVersion, deletedAt: null };
      await tx.route.deleteMany({ where: { trip: { user: where } } });
      // A stale credential must roll back the entire deletion.
      await tx.user.delete({ where, select: { id: true } });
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
};
