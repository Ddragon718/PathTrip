import type { Place, Trip } from '@prisma/client';
import { resolvePlaceData } from '../places/place-data.js';
import { ERROR_CODE } from '../../constants/error-code.js';
import { AppError } from '../../utils/AppError.js';
import { tripRepository } from './trip.repository.js';
import type {
  CreateTripInput,
  TripListQuery,
  UpdateTripInput,
} from './trip.validator.js';

const toDate = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const toDateString = (date: Date): string => date.toISOString().slice(0, 10);

const serializeTrip = (trip: Trip) => ({
  id: trip.id,
  title: trip.title,
  region: trip.region,
  destinationType: trip.destinationType,
  mapPreference: trip.mapPreference,
  startDate: toDateString(trip.startDate),
  endDate: toDateString(trip.endDate),
});

const assertOwner = (trip: Trip | null, userId: number): Trip => {
  if (!trip) {
    throw new AppError(
      404,
      ERROR_CODE.TRIP_NOT_FOUND,
      '여행을 찾을 수 없습니다.'
    );
  }
  if (trip.userId !== userId) {
    throw new AppError(
      403,
      ERROR_CODE.FORBIDDEN,
      '해당 여행에 접근할 권한이 없습니다.'
    );
  }
  return trip;
};

export const tripService = {
  async create(userId: number, input: CreateTripInput) {
    if (input.startDate > input.endDate) {
      throw new AppError(
        400,
        ERROR_CODE.INVALID_DATE_RANGE,
        '날짜 범위가 올바르지 않습니다.'
      );
    }
    const trip = await tripRepository.create({
      userId,
      ...(input.createRequestId && { createRequestId: input.createRequestId }),
      title: input.title,
      region: input.region,
      destinationType: input.destinationType,
      mapPreference: input.mapPreference,
      startDate: toDate(input.startDate),
      endDate: toDate(input.endDate),
    });
    if (
      input.createRequestId &&
      (trip.deletedAt ||
        trip.title !== input.title ||
        trip.region !== input.region ||
        trip.destinationType !== input.destinationType ||
        trip.mapPreference !== input.mapPreference ||
        toDateString(trip.startDate) !== input.startDate ||
        toDateString(trip.endDate) !== input.endDate)
    ) {
      throw new AppError(
        409,
        ERROR_CODE.INVALID_INPUT,
        '이미 처리된 여행이 변경됐어요. 여행 목록을 확인해 주세요.'
      );
    }
    return { tripId: trip.id };
  },

  async list(userId: number, query: TripListQuery, trash = false) {
    const { items, total } = await tripRepository.findManyByUser(
      userId,
      query.page,
      query.limit,
      trash
    );
    return {
      items: items.map((trip) => ({
        ...serializeTrip(trip),
        placeCount: trip._count.places,
        ...(trip.deletedAt && { deletedAt: trip.deletedAt.toISOString() }),
      })),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  },

  async detail(userId: number, tripId: number) {
    const trip = assertOwner(
      await tripRepository.findById(tripId, true),
      userId
    );
    const withPlaces = trip as Trip & {
      places?: Place[];
      days?: { day: number; startMinute: number; originId: number | null }[];
    };
    const ids = new Set(withPlaces.places?.map((p) => p.id));
    return {
      ...serializeTrip(trip),
      ...(withPlaces.days?.length
        ? {
            days: withPlaces.days.map((d) => ({
              ...d,
              originId: d.originId && ids.has(d.originId) ? d.originId : null,
            })),
          }
        : {}),
      hasCustomOrder:
        withPlaces.places?.some((p) => p.position != null) ?? false,
      places: await Promise.all(
        (withPlaces.places ?? []).map((place) => resolvePlaceData(place))
      ),
    };
  },

  async update(userId: number, tripId: number, input: UpdateTripInput) {
    const trip = assertOwner(await tripRepository.findById(tripId), userId);
    const startDate = input.startDate
      ? toDate(input.startDate)
      : trip.startDate;
    const endDate = input.endDate ? toDate(input.endDate) : trip.endDate;
    if (startDate > endDate) {
      throw new AppError(
        400,
        ERROR_CODE.INVALID_DATE_RANGE,
        '날짜 범위가 올바르지 않습니다.'
      );
    }

    const updated = await tripRepository.update(tripId, {
      ...(input.title === undefined ? {} : { title: input.title }),
      ...(input.region === undefined ? {} : { region: input.region }),
      ...(input.destinationType === undefined
        ? {}
        : { destinationType: input.destinationType }),
      ...(input.mapPreference === undefined
        ? {}
        : { mapPreference: input.mapPreference }),
      ...(input.startDate === undefined ? {} : { startDate }),
      ...(input.endDate === undefined ? {} : { endDate }),
    });
    return serializeTrip(updated);
  },

  async remove(userId: number, tripId: number) {
    assertOwner(await tripRepository.findById(tripId), userId);
    const { count } = await tripRepository.softDelete(tripId, userId);
    if (!count) {
      throw new AppError(
        404,
        ERROR_CODE.TRIP_NOT_FOUND,
        '여행을 찾을 수 없습니다.'
      );
    }
  },

  async restore(userId: number, tripId: number) {
    const { count } = await tripRepository.restore(tripId, userId);
    if (!count) {
      throw new AppError(
        404,
        ERROR_CODE.TRIP_NOT_FOUND,
        '삭제 보관함에서 여행을 찾을 수 없습니다.'
      );
    }
  },

  assertOwner,
};
