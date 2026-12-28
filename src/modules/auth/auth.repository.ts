import { prisma } from '../../lib/prisma.js';
import type { Prisma } from '@prisma/client';

export const authRepository = {
  async recordLogin(
    userId: number,
    session?: Omit<Prisma.LoginSessionUncheckedCreateInput, 'userId'>
  ) {
    await prisma.$transaction(async (tx) => {
      if (session)
        await tx.loginSession.create({ data: { ...session, userId } });
      await tx.accountEvent.create({ data: { userId, action: 'LOGIN' } });
    });
  },

  async renewSession(
    id: string,
    tokenHash: string,
    now: Date,
    expiresAt: Date
  ) {
    const session = await prisma.loginSession.findUnique({
      where: { id, tokenHash, expiresAt: { gt: now } },
      select: {
        sessionVersion: true,
        user: {
          select: {
            id: true,
            email: true,
            sessionVersion: true,
            deletedAt: true,
          },
        },
      },
    });
    if (
      !session ||
      session.user.deletedAt ||
      session.sessionVersion !== session.user.sessionVersion
    )
      return null;
    // An expired or concurrently revoked session must never be recreated.
    const { count } = await prisma.loginSession.updateMany({
      where: {
        id,
        tokenHash,
        expiresAt: { gt: now },
        user: { deletedAt: null, sessionVersion: session.sessionVersion },
      },
      data: { expiresAt },
    });
    return count ? session.user : null;
  },

  revokeSession(id: string, tokenHash: string) {
    return prisma.loginSession.deleteMany({ where: { id, tokenHash } });
  },

  purgeExpiredSessions() {
    return prisma.loginSession.deleteMany({
      where: { expiresAt: { lte: new Date() } },
    });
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
      await tx.loginSession.deleteMany({ where: { userId: id } });
      await tx.accountEvent.create({ data: { userId: id, action } });
      return true;
    });
  },

  async isSessionActive(
    id: number,
    sessionVersion: number,
    sessionId?: string
  ) {
    const user = await prisma.user.findFirst({
      where: {
        id,
        sessionVersion,
        deletedAt: null,
        ...(sessionId
          ? {
              loginSessions: {
                some: {
                  id: sessionId,
                  sessionVersion,
                  expiresAt: { gt: new Date() },
                },
              },
            }
          : {}),
      },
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
