import { prisma } from '../../lib/prisma.js';

export const authRepository = {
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
