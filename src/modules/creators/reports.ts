import { prisma } from '../../lib/prisma.js';
import { ERROR_CODE } from '../../constants/error-code.js';
import { AppError } from '../../utils/AppError.js';
import type { ReportQuery, ReportResolution } from './creator.dto.js';

async function requireAdmin(id: number) {
  const admin = await prisma.user.findFirst({
    where: { id, role: 'ADMIN', deletedAt: null },
    select: { id: true },
  });
  if (!admin)
    throw new AppError(
      403,
      ERROR_CODE.FORBIDDEN,
      '관리자만 신고를 검토할 수 있어요.'
    );
}

// No reporter identity, profile data, or private trip fields in review. Only
// fetch the current visible text for pending reports, never retain a copy.
async function content({
  targetType,
  targetId: id,
}: {
  targetType: string;
  targetId: number;
}) {
  if (targetType === 'POST') {
    const post = await prisma.creatorPost.findFirst({
      where: {
        id,
        removedAt: null,
        author: {
          deletedAt: null,
          channelPrivate: false,
          creatorBio: { not: null },
        },
        trip: { deletedAt: null, destinationType: 'DOMESTIC' },
      },
      select: { title: true, description: true, region: true, stops: true },
    });
    return post
      ? [
          post.title,
          post.description,
          post.region,
          post.stops.join(' → '),
        ].join('\n')
      : null;
  }
  const where = { id, deletedAt: null, user: { deletedAt: null } };
  if (targetType === 'RECOMMENDATION') {
    const item = await prisma.visitorRecommendation.findFirst({
      where,
      select: { placeName: true, note: true, address: true },
    });
    return item
      ? [item.placeName, item.address, item.note].filter(Boolean).join('\n')
      : null;
  }
  const select = { body: true } as const;
  const row =
    targetType === 'QUESTION'
      ? await prisma.communityQuestion.findFirst({ where, select })
      : await prisma.communityAnswer.findFirst({
          where: {
            ...where,
            question: { deletedAt: null, user: { deletedAt: null } },
          },
          select,
        });
  return row?.body ?? null;
}

export async function listReports(
  viewer: number,
  { scope, page, limit }: ReportQuery
) {
  if (scope === 'pending') await requireAdmin(viewer);
  const where =
    scope === 'mine' ? { reporterId: viewer } : { status: 'PENDING' };
  const [rows, total] = await prisma.$transaction([
    prisma.socialReport.findMany({
      where,
      select: {
        id: true,
        targetType: true,
        targetId: true,
        reason: true,
        status: true,
        createdAt: true,
        resolvedAt: true,
      },
      orderBy: { id: scope === 'mine' ? 'desc' : 'asc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.socialReport.count({ where }),
  ]);
  const items =
    scope === 'mine'
      ? rows
      : await Promise.all(
          rows.map(async (row) => ({ ...row, content: await content(row) }))
        );
  return {
    items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function resolveReport(
  viewer: number,
  id: number,
  { decision }: ReportResolution
) {
  await requireAdmin(viewer);
  await prisma.$transaction(async (tx) => {
    const report = await tx.socialReport.findFirst({
      where: { id, status: 'PENDING' },
      select: { targetId: true, targetType: true },
    });
    if (!report)
      throw new AppError(
        404,
        ERROR_CODE.NOT_FOUND,
        '이미 처리했거나 없는 신고예요.'
      );
    const now = new Date();
    const updated = await tx.socialReport.updateMany({
      where: {
        ...(decision === 'REMOVED' ? report : { id }),
        status: 'PENDING',
      },
      data: { status: decision, resolvedAt: now },
    });
    if (!updated.count)
      throw new AppError(
        409,
        ERROR_CODE.INVALID_INPUT,
        '처리 상태가 바뀌었어요. 목록을 다시 확인해 주세요.'
      );
    if (decision !== 'REMOVED') return;
    const { targetId, targetType } = report;
    const input = {
      where: { id: targetId, deletedAt: null },
      data: { deletedAt: now },
    };
    const changed =
      targetType === 'POST'
        ? await tx.creatorPost.updateMany({
            where: {
              id: targetId,
              removedAt: null,
              author: { channelPrivate: false, deletedAt: null },
              trip: { deletedAt: null },
            },
            data: { removedAt: now },
          })
        : targetType === 'QUESTION'
          ? await tx.communityQuestion.updateMany(input)
          : targetType === 'ANSWER'
            ? await tx.communityAnswer.updateMany({
                ...input,
                where: { ...input.where, question: { deletedAt: null } },
              })
            : await tx.visitorRecommendation.updateMany(input);
    if (!changed.count)
      throw new AppError(
        409,
        ERROR_CODE.INVALID_INPUT,
        '이미 삭제되었거나 볼 수 없는 글이에요.'
      );
  });
}
