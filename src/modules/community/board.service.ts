import { Prisma, type Neighborhood } from '@prisma/client';
import { ERROR_CODE } from '../../constants/error-code.js';
import { AppError } from '../../utils/AppError.js';
import { userService } from '../users/user.service.js';
import { boardRepository as board, pageSize } from './board.repository.js';
import type { BoardPost } from './community.dto.js';
import { regionClient } from './region.client.js';

function missingPost() {
  return new AppError(404, ERROR_CODE.NOT_FOUND, '게시글을 찾을 수 없어요.');
}

async function knownRegion(id: string) {
  if (!(await board.getRegion(id)))
    throw new AppError(
      404,
      ERROR_CODE.REGION_NOT_FOUND,
      '검색한 지역을 선택해 주세요.'
    );
}

type Row = {
  id: number;
  createdAt: Date;
  body: string;
  userId: number;
  user: { nickname: string };
};
function feed<T extends Row>(
  rows: T[],
  viewer: number,
  admin: boolean,
  badges: (row: T) => {
    region: Neighborhood;
    answerCount: number;
    visited: boolean;
    local: boolean;
  }
) {
  return {
    hasMore: rows.length > pageSize,
    items: rows.slice(0, pageSize).map((row) => ({
      id: row.id,
      body: row.body,
      createdAt: row.createdAt.toISOString(),
      userId: row.userId,
      author: row.user.nickname,
      mine: row.userId === viewer,
      canDelete: admin || row.userId === viewer,
      ...badges(row),
    })),
  };
}

export const boardService = {
  home: board.home,
  async search(query: string) {
    return board.register(await regionClient.resolve(query));
  },
  async setHome(viewer: number, regionId: string | null) {
    if (regionId !== null) await knownRegion(regionId);
    await board.setHome(viewer, regionId);
  },
  async questions(viewer: number, page: number, regionId?: string) {
    if (regionId !== undefined) await knownRegion(regionId);
    const [user, rows] = await Promise.all([
      userService.getMe(viewer),
      board.questions(viewer, page, regionId),
    ]);
    return feed(rows, viewer, user.role === 'ADMIN', (row) => ({
      region: row.region,
      answerCount: row._count.answers,
      local: false,
      visited: false,
    }));
  },
  async answers(viewer: number, id: number, page: number) {
    const parent = await board.question(viewer, id);
    if (!parent) throw missingPost();
    const [user, rows] = await Promise.all([
      userService.getMe(viewer),
      board.answers(viewer, id, parent.region.id, page),
    ]);
    return feed(rows, viewer, user.role === 'ADMIN', (row) => ({
      region: parent.region,
      answerCount: 0,
      local: row.user.homeRegionId === parent.region.id,
      visited: row.user._count.regionVisits > 0,
    }));
  },
  async ask(viewer: number, regionId: string, body: string) {
    await knownRegion(regionId);
    return board.ask(viewer, regionId, body);
  },
  async answer(viewer: number, questionId: number, body: string) {
    try {
      return await board.answer(viewer, questionId, body);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === 'P2025' || error.code === 'P2018')
      )
        throw missingPost();
      throw error;
    }
  },
  async remove(viewer: number, post: BoardPost) {
    const user = await userService.getMe(viewer);
    const result = await board.remove(viewer, user.role === 'ADMIN', post);
    if (!result.count) throw missingPost();
  },
};
