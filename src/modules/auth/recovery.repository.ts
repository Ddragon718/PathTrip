import { prisma } from '../../lib/prisma.js';
import type { FindIdInput } from './auth.validator.js';

export const CODE_LIFETIME = 10 * 60_000;
const RESEND_DELAY = 60_000;
export const MAX_ATTEMPTS = 5;

export const recoveryRepository = {
  async reminderRecipient({ nickname, emailPrefix }: FindIdInput) {
    const matches = await prisma.user.findMany({
      where: {
        deletedAt: null,
        nickname,
        // PostgreSQL LIKE pattern characters must match the literal email prefix.
        ...(emailPrefix
          ? { email: { startsWith: emailPrefix.replace(/[\\%_]/g, '\\$&') } }
          : {}),
      },
      select: { id: true, email: true },
      take: 2,
    });
    if (matches.length !== 1 || !matches[0]) return;
    const { id, email } = matches[0];
    const claimed = await prisma.user.updateMany({
      where: {
        id,
        deletedAt: null,
        OR: [
          { idReminderSentAt: null },
          { idReminderSentAt: { lte: new Date(Date.now() - RESEND_DELAY) } },
        ],
      },
      data: { idReminderSentAt: new Date() },
    });
    if (claimed.count) return email;
  },

  async issue(email: string, resetDigest: string) {
    const now = Date.now();
    const result = await prisma.user.updateMany({
      where: {
        email,
        deletedAt: null,
        OR: [
          { resetExpiresAt: null },
          {
            resetExpiresAt: {
              lte: new Date(now + CODE_LIFETIME - RESEND_DELAY),
            },
          },
        ],
      },
      data: {
        resetDigest,
        resetExpiresAt: new Date(now + CODE_LIFETIME),
        resetAttempts: 0,
      },
    });
    return result.count === 1;
  },

  async activeChallenge(email: string) {
    return prisma.user.findFirst({
      where: {
        email,
        deletedAt: null,
        resetExpiresAt: { gt: new Date() },
        resetAttempts: { lt: MAX_ATTEMPTS },
      },
      select: { id: true, resetDigest: true },
    });
  },

  async recordFailure(id: number, resetDigest: string) {
    await prisma.user.updateMany({
      where: { id, resetDigest, resetAttempts: { lt: MAX_ATTEMPTS } },
      data: { resetAttempts: { increment: 1 } },
    });
  },

  async consume(id: number, resetDigest: string, passwordHash: string) {
    // Recheck after bcrypt. Two concurrent submissions can only change the password once.
    const result = await prisma.user.updateMany({
      where: {
        id,
        deletedAt: null,
        resetDigest,
        resetAttempts: { lt: MAX_ATTEMPTS },
        resetExpiresAt: { gt: new Date() },
      },
      data: {
        passwordHash,
        sessionVersion: { increment: 1 },
        resetDigest: null,
        resetExpiresAt: null,
        resetAttempts: 0,
      },
    });
    return result.count === 1;
  },
};
