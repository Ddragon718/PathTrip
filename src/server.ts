import { app } from './app.js';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { startHistoryCleanup } from './modules/users/history.repository.js';

import { authRepository } from './modules/auth/auth.repository.js';

const stopCleanup = startHistoryCleanup();
const purgeSessions = () =>
  void authRepository
    .purgeExpiredSessions()
    .catch(() => console.error('만료된 로그인 정리 실패'));
purgeSessions();
const sessionCleanup = setInterval(purgeSessions, 60 * 60 * 1000).unref();
const server = app.listen(env.PORT, env.HOST, () => {
  console.log(`PathTrip API listening on http://${env.HOST}:${env.PORT}`);
});

const shutdown = (signal: string): void => {
  console.log(`${signal} received. Shutting down gracefully.`);
  stopCleanup();
  clearInterval(sessionCleanup);
  server.close(() => {
    void prisma.$disconnect().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
