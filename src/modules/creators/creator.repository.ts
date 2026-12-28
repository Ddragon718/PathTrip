import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { placeOrder } from '../places/place.repository.js';
import type { PeopleQuery, PostsQuery, PostText } from './creator.dto.js';

// Keep account photos, credentials and private trip data out of social responses.
const identity = { id: true, nickname: true, avatar: true } as const;
const visibleUser = { deletedAt: null, creatorBio: { not: null } };
const visibleTrip = { deletedAt: null, destinationType: 'DOMESTIC' } as const;
const join = (id: number) =>
  prisma.user.updateMany({
    where: { id, deletedAt: null, creatorBio: null },
    data: { creatorBio: '' },
  });

export const creatorRepository = {
  profile(viewer: number, id: number) {
    return prisma.user.findFirst({
      where: { id, ...(id === viewer ? { deletedAt: null } : visibleUser) },
      select: {
        ...identity,
        creatorBio: true,
        followers: { where: { followerId: viewer }, select: { id: true } },
        _count: {
          select: {
            creatorPosts: { where: { trip: visibleTrip } },
            following: { where: { creator: visibleUser } },
            followers: { where: { follower: visibleUser } },
          },
        },
      },
    });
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
  async people(id: number, { kind, page, limit }: PeopleQuery) {
    const where: Prisma.UserWhereInput = {
      ...visibleUser,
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
  async posts(viewer: number, { scope, authorId, page, limit }: PostsQuery) {
    const where: Prisma.CreatorPostWhereInput = {
      trip: visibleTrip,
      ...(authorId ? { authorId } : {}),
      author: {
        ...visibleUser,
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
        orderBy: { id: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.creatorPost.count({ where }),
    ]);
    return { items, total };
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
      where: { authorId, id, trip: visibleTrip },
      data: { title, description },
    });
  },
  removePost(authorId: number, id: number) {
    return prisma.creatorPost.deleteMany({ where: { authorId, id } });
  },
};
