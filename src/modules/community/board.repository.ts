import { prisma } from '../../lib/prisma.js';
import { unblocked } from '../creators/creator.repository.js';
import type { BoardPost } from './community.dto.js';

const visible = (viewer: number) => ({
  deletedAt: null,
  user: { deletedAt: null, ...unblocked(viewer) },
});
const region = { select: { id: true, label: true } } as const;
const fields = { id: true, userId: true, body: true, createdAt: true } as const;
export const pageSize = 20;
const slice = (page: number) => ({
  skip: (page - 1) * pageSize,
  take: pageSize + 1,
});

export const boardRepository = {
  async home(userId: number) {
    const user = await prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { homeRegion: region },
    });
    return user?.homeRegion ?? null;
  },
  register({ id, label }: { id: string; label: string }) {
    return prisma.neighborhood.upsert({
      where: { id },
      create: { id, label },
      update: { label },
      ...region,
    });
  },
  getRegion(id: string) {
    return prisma.neighborhood.findUnique({ where: { id }, ...region });
  },
  setHome(userId: number, regionId: string | null) {
    return prisma.user.updateMany({
      where: { id: userId, deletedAt: null },
      data: { homeRegionId: regionId },
    });
  },
  questions(viewer: number, page: number, regionId?: string) {
    return prisma.communityQuestion.findMany({
      where: {
        ...visible(viewer),
        ...(regionId === undefined ? { userId: viewer } : { regionId }),
      },
      select: {
        ...fields,
        user: { select: { nickname: true } },
        region,
        _count: { select: { answers: { where: visible(viewer) } } },
      },
      orderBy: { id: 'desc' },
      ...slice(page),
    });
  },
  question(viewer: number, id: number) {
    return prisma.communityQuestion.findFirst({
      where: { id, ...visible(viewer) },
      select: { region },
    });
  },
  answers(viewer: number, questionId: number, regionId: string, page: number) {
    const now = new Date();
    return prisma.communityAnswer.findMany({
      where: {
        questionId,
        ...visible(viewer),
        question: { regionId, ...visible(viewer) },
      },
      select: {
        ...fields,
        user: {
          select: {
            nickname: true,
            homeRegionId: true,
            _count: {
              select: {
                regionVisits: {
                  where: {
                    regionId,
                    verifiedAt: { lte: now },
                    expiresAt: { gt: now },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { id: 'desc' },
      ...slice(page),
    });
  },
  ask(userId: number, regionId: string, body: string) {
    return prisma.communityQuestion.create({
      data: { userId, regionId, body },
      select: { id: true },
    });
  },
  answer(userId: number, questionId: number, body: string) {
    // A nested connect conditions the write on the parent's visibility.
    return prisma.communityAnswer.create({
      data: {
        body,
        user: { connect: { id: userId, deletedAt: null } },
        question: { connect: { id: questionId, ...visible(userId) } },
      },
      select: { id: true },
    });
  },
  remove(viewer: number, admin: boolean, { kind, id }: BoardPost) {
    const where = {
      id,
      ...visible(viewer),
      ...(admin ? {} : { userId: viewer }),
    };
    const data = { deletedAt: new Date() };
    return kind === 'QUESTION'
      ? prisma.communityQuestion.updateMany({ where, data })
      : prisma.communityAnswer.updateMany({
          where: { ...where, question: visible(viewer) },
          data,
        });
  },
};
