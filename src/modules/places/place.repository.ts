import type { PlaceCategory, PlacePriority } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';

import { ERROR_CODE } from '../../constants/error-code.js';
import { AppError } from '../../utils/AppError.js';
import type { BatchPlaceInput } from './place.validator.js';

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
            address: place.address ?? null,
            tripId,
          })),
        });
      return {
        addedCount: pending.length,
        places: await tx.place.findMany({ where, orderBy: { id: 'asc' } }),
      };
    });
  },

  findManyByTrip(tripId: number) {
    return prisma.place.findMany({
      where: { tripId, deletedAt: null },
      orderBy: [{ priority: 'asc' }, { id: 'asc' }],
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
