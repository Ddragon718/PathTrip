import type { PlaceCategory, PlacePriority } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';

import { ERROR_CODE } from '../../constants/error-code.js';
import { AppError } from '../../utils/AppError.js';
import type { BatchPlaceInput, ReorderPlacesInput } from './place.validator.js';

export const placeOrder = [
  { position: 'asc' as const },
  { id: 'asc' as const },
];

function identity(place: {
  name: string;
  latitude: number;
  longitude: number;
}) {
  return [
    place.name.normalize('NFKC').trim().toLowerCase(),
    place.latitude.toFixed(5),
    place.longitude.toFixed(5),
  ].join('|');
}

export interface PlaceWriteData {
  googlePlaceId?: string;
  name?: string;
  category?: PlaceCategory;
  address?: string | null;
  isMapPin?: boolean;
  accessNote?: string | null;
  latitude?: number;
  longitude?: number;
  priority?: PlacePriority;
  stayTimeMinutes?: number;
}

export const placeRepository = {
  create(
    data: PlaceWriteData & {
      tripId: number;
      name: string;
      category: PlaceCategory;
      latitude: number;
      longitude: number;
    }
  ) {
    return prisma.place.create({ data });
  },

  addDomesticPlaces(
    userId: number,
    tripId: number,
    places: BatchPlaceInput['places']
  ) {
    return prisma.$transaction(async (tx) => {
      // Serialize submissions for one trip, including retries after a lost response.
      const locked = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM trips WHERE id=${tripId} AND user_id=${userId}
          AND deleted_at IS NULL AND destination_type='DOMESTIC' FOR UPDATE`;
      if (!locked.length)
        throw new AppError(
          404,
          ERROR_CODE.TRIP_NOT_FOUND,
          '여행을 찾을 수 없습니다.'
        );
      const where = { tripId, deletedAt: null };
      const current = await tx.place.findMany({
        where,
        select: { name: true, latitude: true, longitude: true },
      });
      const seen = new Set(current.map(identity));
      const pending = places.filter((place) => {
        const key = identity(place);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      if (pending.length && current.length + pending.length > 500)
        throw new AppError(
          400,
          ERROR_CODE.INVALID_INPUT,
          '한 여행에 장소를 최대 500곳까지 담을 수 있어요.'
        );
      if (pending.length)
        await tx.place.createMany({
          data: pending.map((place) => ({
            ...place,
            isMapPin: place.isMapPin ?? false,
            accessNote: place.accessNote ?? null,
            address: place.address ?? null,
            tripId,
          })),
        });
      return {
        addedCount: pending.length,
        places: await tx.place.findMany({ where, orderBy: placeOrder }),
      };
    });
  },

  reorder(userId: number, tripId: number, input: ReorderPlacesInput) {
    return prisma.$transaction(async (tx) => {
      // Use the same trip lock as batch additions. Lock live rows against deletion.
      const trip = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM trips WHERE id=${tripId} AND user_id=${userId}
          AND deleted_at IS NULL AND destination_type='DOMESTIC' FOR UPDATE`;
      if (!trip.length) return false;
      const current = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM places WHERE trip_id=${tripId} AND deleted_at IS NULL
        ORDER BY position ASC NULLS LAST, id ASC FOR UPDATE`;
      if (
        current.length !== input.previousPlaceIds.length ||
        current.some((p, i) => p.id !== input.previousPlaceIds[i])
      ) {
        return (
          current.length === input.placeIds.length &&
          current.every((p, i) => p.id === input.placeIds[i])
        );
      }
      await tx.$executeRaw`
        UPDATE places AS p SET position = ordered.pos::integer, updated_at = NOW()
        FROM unnest(${input.placeIds}::integer[]) WITH ORDINALITY AS ordered(id, pos)
        WHERE p.trip_id=${tripId} AND p.deleted_at IS NULL AND p.id = ordered.id`;
      return true;
    });
  },

  findManyByTrip(tripId: number) {
    return prisma.place.findMany({
      where: { tripId, deletedAt: null },
      orderBy: placeOrder,
    });
  },

  findById(id: number) {
    return prisma.place.findFirst({ where: { id, deletedAt: null } });
  },

  update(id: number, data: PlaceWriteData) {
    return prisma.place.update({ where: { id }, data });
  },

  softDelete(id: number) {
    return prisma.place.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  },
};
