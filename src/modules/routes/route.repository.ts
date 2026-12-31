import { createHash } from 'node:crypto';
import { Prisma, type OptimizationType } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';

interface RoutePlaceWrite {
  placeId: number;
  visitOrder: number;
  estimatedArrivalTime?: Date;
  moveTimeFromPreviousMinutes?: number;
  moveTimeFromPreviousSeconds?: number;
  distanceFromPreviousMeters?: number;
}

// The label is editable. Identical ordered snapshots share an ID even on concurrent retries.
export function snapshotKey(input: {
  places: RoutePlaceWrite[];
  transportType?: string;
  optimizationType: string;
}) {
  const ordered = [...input.places].sort((a, b) => a.visitOrder - b.visitOrder);
  return createHash('sha256')
    .update(
      JSON.stringify([
        input.transportType ?? 'PUBLIC_TRANSIT',
        input.optimizationType,
        ordered.map((p) => [
          p.placeId,
          p.estimatedArrivalTime,
          p.distanceFromPreviousMeters,
          p.moveTimeFromPreviousSeconds ??
            (p.moveTimeFromPreviousMinutes ?? 0) * 60,
        ]),
      ])
    )
    .digest('hex');
}

export const routeRepository = {
  async create(data: {
    tripId: number;
    name?: string;
    optimizationType: OptimizationType;
    totalDistanceMeters: number;
    totalMoveTimeMinutes: number;
    totalMoveTimeSeconds?: number;
    transportType?: string;
    places: RoutePlaceWrite[];
  }) {
    const key = snapshotKey(data);
    const routeData: Prisma.RouteCreateInput = {
      snapshotKey: key,
      trip: { connect: { id: data.tripId } },
      ...(data.name === undefined ? {} : { name: data.name }),
      optimizationType: data.optimizationType,
      totalDistanceMeters: data.totalDistanceMeters,
      totalMoveTimeMinutes: data.totalMoveTimeMinutes,
      totalMoveTimeSeconds: data.totalMoveTimeSeconds ?? null,
      transportType: data.transportType ?? null,
      places: { create: data.places },
    };
    try {
      return await prisma.route.create({ data: routeData });
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== 'P2002'
      )
        throw error;
      const existing = await prisma.route.findFirst({
        where: { tripId: data.tripId, snapshotKey: key, deletedAt: null },
      });
      if (!existing) throw error;
      return existing;
    }
  },
  change(userId: number, tripId: number, id: number, name?: string) {
    return prisma.route.updateMany({
      where: { id, tripId, deletedAt: null, trip: { userId, deletedAt: null } },
      data:
        name === undefined
          ? { deletedAt: new Date(), snapshotKey: null }
          : { name },
    });
  },

  findManyByTrip(tripId: number) {
    return prisma.route.findMany({
      where: { tripId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: {
        places: {
          orderBy: { visitOrder: 'asc' },
          include: { place: true },
        },
      },
    });
  },
};
