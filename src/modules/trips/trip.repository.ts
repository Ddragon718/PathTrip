import {
  Prisma,
  type DestinationType,
  type MapPreference,
} from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { span } from './schedule.js';
import { placeOrder } from '../places/place.repository.js';

export const tripRepository = {
  async create(data: {
    userId: number;
    createRequestId?: string;
    title: string;
    region: string;
    destinationType: DestinationType;
    mapPreference: MapPreference;
    startDate: Date;
    endDate: Date;
  }) {
    try {
      return await prisma.trip.create({ data });
    } catch (error) {
      const { userId, createRequestId } = data;
      if (
        createRequestId &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await prisma.trip.findUnique({
          where: { userId_createRequestId: { userId, createRequestId } },
        });
        if (existing) return existing;
      }
      throw error;
    }
  },

  async findManyByUser(
    userId: number,
    page: number,
    limit: number,
    trash = false
  ) {
    const where: Prisma.TripWhereInput = {
      userId,
      deletedAt: trash ? { not: null } : null,
    };
    const [items, total] = await prisma.$transaction([
      prisma.trip.findMany({
        where,
        include: {
          _count: { select: { places: { where: { deletedAt: null } } } },
        },
        orderBy: trash
          ? [{ deletedAt: 'desc' }, { id: 'desc' }]
          : [{ startDate: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.trip.count({ where }),
    ]);
    return { items, total };
  },

  findById(id: number, includePlaces = false) {
    return prisma.trip.findFirst({
      where: { id, deletedAt: null },
      ...(includePlaces
        ? {
            include: {
              days: {
                select: { day: true, startMinute: true, originId: true },
              },
              places: {
                where: { deletedAt: null },
                orderBy: placeOrder,
              },
            },
          }
        : {}),
    });
  },

  update(
    id: number,
    data: {
      title?: string;
      region?: string;
      startDate?: Date;
      endDate?: Date;
      destinationType?: DestinationType;
      mapPreference?: MapPreference;
    }
  ) {
    // Day numbers move with the start date. Shortening a trip never removes a place.
    return prisma.$transaction(async (tx) => {
      const updated = await tx.trip.update({
        where: { id, deletedAt: null },
        data,
      });
      if (data.startDate || data.endDate) {
        const last = span(updated.startDate, updated.endDate);
        await tx.place.updateMany({
          where: { tripId: id, visitDay: { gt: last } },
          data: { visitDay: null, reservationMinute: null },
        });
        await tx.tripDay.deleteMany({
          where: { tripId: id, day: { gt: last } },
        });
      }
      return updated;
    });
  },

  softDelete(id: number, userId: number) {
    return prisma.trip.updateMany({
      where: { id, userId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
  },

  restore(id: number, userId: number) {
    return prisma.trip.updateMany({
      where: { id, userId, deletedAt: { not: null } },
      data: { deletedAt: null },
    });
  },
};
