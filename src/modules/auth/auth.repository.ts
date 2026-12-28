import { prisma } from '../../lib/prisma.js';
import type { Prisma } from '@prisma/client';

export const authRepository = {
  recordLogin(userId: number) {
    return prisma.accountEvent.create({ data: { userId, action: 'LOGIN' } });
  },

  replacePassword(
    id: number,
    where: Prisma.UserWhereInput,
    passwordHash: string,
    action: 'PASSWORD_CHANGED' | 'PASSWORD_RESET'
  ) {
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { ...where, id, deletedAt: null },
        data: {
          passwordHash,
          sessionVersion: { increment: 1 },
          resetDigest: null,
          resetExpiresAt: null,
          resetAttempts: 0,
        },
      });
      if (!count) return false;
      await tx.accountEvent.create({ data: { userId: id, action } });
      return true;
    });
  },

  async isSessionActive(id: number, sessionVersion: number) {
    const user = await prisma.user.findFirst({
      where: { id, sessionVersion, deletedAt: null },
      select: { id: true },
    });
    return user !== null;
  },

  findUserByEmail(email: string) {
    return prisma.user.findFirst({ where: { email, deletedAt: null } });
  },

  createUser(data: { email: string; passwordHash: string; nickname: string }) {
    return prisma.user.create({ data });
  },
};
