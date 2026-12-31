import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { placeOrder } from '../places/place.repository.js';
import type {
  PeopleQuery,
  PostsQuery,
  PostText,
  Report,
} from './creator.dto.js';

// Keep account photos, credentials and private trip data out of social responses.
const identity = { id: true, nickname: true, avatar: true } as const;
export function unblocked(viewer: number) {
  return {
    blocking: { none: { blockedId: viewer } },
    blockedBy: { none: { blockerId: viewer } },
  };
}
const activeMember = (viewer: number) => ({
  deletedAt: null,
  ...unblocked(viewer),
});
const visibleUser = (viewer: number) => ({
  ...activeMember(viewer),
  creatorBio: { not: null },
  channelPrivate: false,
});
const visibleTrip = { deletedAt: null, destinationType: 'DOMESTIC' } as const;
const join = (id: number) =>
  prisma.user.updateMany({
    where: { id, deletedAt: null, creatorBio: null },
    data: { creatorBio: '' },
  });

export const creatorRepository = {
  profile(viewer: number, id: number) {
    return prisma.user.findFirst({
      where: {
        id,
        ...(id === viewer ? { deletedAt: null } : visibleUser(viewer)),
      },
      select: {
        ...identity,
        creatorBio: true,
        channelPrivate: true,
        followers: { where: { followerId: viewer }, select: { id: true } },
        _count: {
          select: {
            creatorPosts: { where: { trip: visibleTrip, removedAt: null } },
            following: { where: { creator: visibleUser(viewer) } },
            followers: { where: { follower: visibleUser(viewer) } },
          },
        },
      },
    });
  },
  async privacy(id: number, channelPrivate: boolean) {
    await prisma.user.update({
      where: { id, deletedAt: null },
      data: { channelPrivate },
      select: { id: true },
    });
  },
  blockedUsers(blockerId: number) {
    return prisma.user.findMany({
      where: { deletedAt: null, blockedBy: { some: { blockerId } } },
      select: identity,
      orderBy: { id: 'desc' },
    });
  },
  async block(blockerId: number, blockedId: number) {
    return prisma.$transaction(async (tx) => {
      // Block only people already visible to this viewer. A guessed numeric ID
      // must not reveal an otherwise private account through the blocked list.
      const member = await tx.user.findFirst({
        where: {
          id: blockedId,
          deletedAt: null,
          OR: [
            { blockedBy: { some: { blockerId } } },
            {
              AND: [
                unblocked(blockerId),
                {
                  OR: [
                    { channelPrivate: false, creatorBio: { not: null } },
                    { visitorRecommendations: { some: { deletedAt: null } } },
                    { questions: { some: { deletedAt: null } } },
                    {
                      answers: {
                        some: {
                          deletedAt: null,
                          question: {
                            deletedAt: null,
                            user: activeMember(blockerId),
                          },
                        },
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
        select: { id: true },
      });
      if (!member) return false;
      await tx.userBlock.createMany({
        data: [{ blockerId, blockedId }],
        skipDuplicates: true,
      });
      await tx.creatorFollow.deleteMany({
        where: {
          OR: [
            { followerId: blockerId, creatorId: blockedId },
            { followerId: blockedId, creatorId: blockerId },
          ],
        },
      });
      return true;
    });
  },
  unblock(blockerId: number, blockedId: number) {
    return prisma.userBlock.deleteMany({ where: { blockerId, blockedId } });
  },
  async report(reporterId: number, input: Report) {
    const { targetType, targetId: id } = input;
    const shared = {
      id,
      deletedAt: null,
      userId: { not: reporterId },
      user: activeMember(reporterId),
    };
    const select = { id: true } as const;
    const target =
      targetType === 'POST'
        ? await prisma.creatorPost.findFirst({
            where: {
              id,
              trip: visibleTrip,
              removedAt: null,
              authorId: { not: reporterId },
              author: visibleUser(reporterId),
            },
            select,
          })
        : targetType === 'QUESTION'
          ? await prisma.communityQuestion.findFirst({ where: shared, select })
          : targetType === 'ANSWER'
            ? await prisma.communityAnswer.findFirst({
                where: {
                  ...shared,
                  question: { deletedAt: null, user: activeMember(reporterId) },
                },
                select,
              })
            : await prisma.visitorRecommendation.findFirst({
                where: shared,
                select,
              });
    if (!target) return false;
    await prisma.socialReport.createMany({
      data: [{ reporterId, ...input }],
      skipDuplicates: true,
    });
    return true;
  },
  updateBio(id: number, creatorBio: string) {
    return prisma.user.update({
      where: { id, deletedAt: null },
      data: { creatorBio },
      select: { id: true },
    });
  },
  async follow(followerId: number, creatorId: number) {
    await prisma.$transaction([
      join(followerId),
      prisma.creatorFollow.createMany({
        data: [{ followerId, creatorId }],
        skipDuplicates: true,
      }),
    ]);
  },
  unfollow(followerId: number, creatorId: number) {
    return prisma.creatorFollow.deleteMany({
      where: { followerId, creatorId },
    });
  },
  async people(viewer: number, id: number, { kind, page, limit }: PeopleQuery) {
    const where: Prisma.UserWhereInput = {
      ...visibleUser(viewer),
      ...(kind === 'followers'
        ? { following: { some: { creatorId: id } } }
        : { followers: { some: { followerId: id } } }),
    };
    const [items, total] = await prisma.$transaction([
      prisma.user.findMany({
        where,
        select: identity,
        orderBy: { id: 'desc' },
        take: limit,
        skip: (page - 1) * limit,
      }),
      prisma.user.count({ where }),
    ]);
    return { items, total };
  },
  async posts(
    viewer: number,
    { scope, authorId, page, limit, ids, q, order }: PostsQuery
  ) {
    const search = q ? await searchPage(viewer, q, page, limit, order) : null;
    const where: Prisma.CreatorPostWhereInput = {
      trip: visibleTrip,
      removedAt: null,
      ...(search ? { id: { in: search.ids } } : {}),
      ...(authorId ? { authorId } : {}),
      ...(ids ? { id: { in: ids } } : {}),
      author: {
        ...(authorId === viewer ? { deletedAt: null } : visibleUser(viewer)),
        ...(scope === 'following'
          ? { followers: { some: { followerId: viewer } } }
          : {}),
      },
    };
    const [items, total] = await prisma.$transaction([
      prisma.creatorPost.findMany({
        where,
        select: {
          id: true,
          title: true,
          description: true,
          region: true,
          stops: true,
          createdAt: true,
          author: { select: identity },
        },
        orderBy: { id: order },
        skip: search ? 0 : (page - 1) * limit,
        take: limit,
      }),
      prisma.creatorPost.count({ where }),
    ]);
    return { items, total: search?.total ?? total };
  },
  source(userId: number, tripId: number, routeId?: number) {
    return prisma.trip.findFirst({
      where: { id: tripId, userId, ...visibleTrip },
      select: {
        region: true,
        places: {
          where: { deletedAt: null },
          orderBy: placeOrder,
          select: { id: true, name: true, googlePlaceId: true },
        },
        routes: {
          where: { id: { in: routeId ? [routeId] : [] }, deletedAt: null },
          select: {
            places: {
              orderBy: { visitOrder: 'asc' },
              select: { placeId: true },
            },
          },
        },
      },
    });
  },
  async publish(
    data: PostText & {
      authorId: number;
      tripId: number;
      region: string;
      stops: string[];
    }
  ) {
    const [, post] = await prisma.$transaction([
      join(data.authorId),
      prisma.creatorPost.create({ data, select: { id: true } }),
    ]);
    return post;
  },
  updatePost(authorId: number, id: number, { title, description }: PostText) {
    return prisma.creatorPost.updateMany({
      where: { authorId, id, trip: visibleTrip, removedAt: null },
      data: { title, description },
    });
  },
  removePost(authorId: number, id: number) {
    return prisma.creatorPost.deleteMany({ where: { authorId, id } });
  },
};

// Search before paging, including partial matches inside the public stop-name
// array. Keep input parameterized and treat % and _ literally.
async function searchPage(
  viewer: number,
  q: string,
  page: number,
  limit: number,
  order: 'asc' | 'desc'
) {
  const direction = order === 'asc' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
  const term = q.normalize('NFC').replace(/\s/g, '').toLowerCase();
  const result = await prisma.$queryRaw<{ ids: number[]; total: number }[]>`
    WITH matches AS (
      SELECT p.id FROM creator_posts p
      JOIN users u ON u.id = p.author_id
      JOIN trips t ON t.id = p.trip_id
      WHERE p.removed_at IS NULL AND t.deleted_at IS NULL AND t.destination_type='DOMESTIC'
        AND u.deleted_at IS NULL AND NOT u.channel_private AND u.creator_bio IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM user_blocks b
          WHERE (b.blocker_id=${viewer} AND b.blocked_id=u.id)
             OR (b.blocked_id=${viewer} AND b.blocker_id=u.id)
        )
        AND EXISTS (
          SELECT 1 FROM unnest(ARRAY[p.title,p.region,u.nickname] || p.stops) AS fields(value)
          WHERE strpos(lower(regexp_replace(normalize(value),'[[:space:]]+','','g')), ${term}) > 0
        )
    )
    SELECT count(*)::int AS total, ARRAY(
      SELECT id FROM matches ORDER BY id ${direction} LIMIT ${limit} OFFSET ${(page - 1) * limit}
    ) AS ids FROM matches`;
  return result[0] ?? { ids: [], total: 0 };
}
