import type { OptimizationType } from '@prisma/client';
import {
  recommendRoute,
  type OptimizationType as PolicyOptimizationType,
  type RoutablePlace,
  type TransportType,
} from '../../constants/route-policy.js';
import { ERROR_CODE } from '../../constants/error-code.js';
import { AppError } from '../../utils/AppError.js';
import { placeRepository } from '../places/place.repository.js';
import { tripRepository } from '../trips/trip.repository.js';
import { tripService } from '../trips/trip.service.js';
import { routeRepository } from './route.repository.js';
import type { RecommendRouteInput, SaveRouteInput } from './route.validator.js';
import { planRoadTrip } from './road.plan.js';
import { leg, roadRequest, noPath } from './road.client.js';
import { transitPlan } from './transit.js';
import type { NavigationInput, TransitInput } from './route.validator.js';
import { resolvePlaceData } from '../places/place-data.js';

async function assertTripOwner(tripId: number, userId: number) {
  return tripService.assertOwner(await tripRepository.findById(tripId), userId);
}

async function domesticTarget(
  userId: number,
  tripId: number,
  input: NavigationInput | TransitInput
) {
  const trip = await assertTripOwner(tripId, userId);
  const target = await placeRepository.findById(input.placeId);
  if (!target || target.tripId !== tripId)
    throw new AppError(
      404,
      ERROR_CODE.PLACE_NOT_FOUND,
      '여행에 포함된 장소를 선택해 주세요.'
    );
  if (trip.destinationType !== 'DOMESTIC' || target.googlePlaceId)
    throw noPath();
  return target;
}

export const routeService = {
  async transit(userId: number, tripId: number, input: TransitInput) {
    const target = await domesticTarget(userId, tripId, input);
    return transitPlan(input, target);
  },
  async navigate(userId: number, tripId: number, input: NavigationInput) {
    const target = await domesticTarget(userId, tripId, input);
    const route = await leg(
      roadRequest(input.transportType, AbortSignal.timeout(6000)),
      input.origin,
      target
    );
    if (route.startGapMeters > 100)
      throw new AppError(
        422,
        ERROR_CODE.ROUTE_NOT_FOUND,
        '현재 위치 근처에 연결된 길을 찾지 못했어요. 도로 또는 보행로에 가까워지면 다시 시도해 주세요.'
      );
    return route;
  },

  async recommend(userId: number, tripId: number, input: RecommendRouteInput) {
    const trip = await assertTripOwner(tripId, userId);
    const available = await placeRepository.findManyByTrip(tripId);
    const byId = new Map(available.map((p) => [p.id, p]));
    const resolve = (id: number) => {
      const place = byId.get(id);
      if (!place)
        throw new AppError(
          404,
          ERROR_CODE.PLACE_NOT_FOUND,
          '여행에 없는 장소가 있어요. 목록을 새로 불러와 주세요.'
        );
      return place;
    };
    const stops = input.placeIds?.map(resolve) ?? available;
    const places = input.originId
      ? [
          {
            ...resolve(input.originId),
            stayTimeMinutes: 0,
            reservationMinute: null,
          },
          ...stops.filter((p) => p.id !== input.originId),
        ]
      : stops;
    if (
      trip.destinationType !== 'DOMESTIC' ||
      places.some((p) => p.googlePlaceId)
    )
      throw noPath();
    if (places.length < 2) {
      throw new AppError(
        400,
        ERROR_CODE.NOT_ENOUGH_PLACES,
        '동선 추천을 위해 최소 2개 이상의 장소가 필요합니다.'
      );
    }
    if (input.transportType !== 'PUBLIC_TRANSIT') {
      return planRoadTrip(
        places,
        new Date(input.startTime),
        input.transportType,
        input.optimizationType,
        undefined,
        input.originId
      );
    }
    return recommendRoute(
      places as RoutablePlace[],
      new Date(input.startTime),
      input.transportType as TransportType,
      input.optimizationType as PolicyOptimizationType,
      input.originId
    );
  },

  async save(userId: number, tripId: number, input: SaveRouteInput) {
    await assertTripOwner(tripId, userId);
    const activePlaces = await placeRepository.findManyByTrip(tripId);
    const activePlaceIds = new Set(activePlaces.map((place) => place.id));
    if (input.places.some((place) => !activePlaceIds.has(place.placeId))) {
      throw new AppError(
        404,
        ERROR_CODE.PLACE_NOT_FOUND,
        '여행에 포함되지 않은 장소가 있습니다.'
      );
    }

    const route = await routeRepository.create({
      tripId,
      ...(input.name === undefined ? {} : { name: input.name }),
      optimizationType: input.optimizationType as OptimizationType,
      totalDistanceMeters: input.totalDistanceMeters,
      totalMoveTimeMinutes:
        input.totalMoveTimeSeconds === undefined
          ? input.totalMoveTimeMinutes
          : Math.ceil(input.totalMoveTimeSeconds / 60),
      ...(input.transportType ? { transportType: input.transportType } : {}),
      ...(input.totalMoveTimeSeconds === undefined
        ? {}
        : { totalMoveTimeSeconds: input.totalMoveTimeSeconds }),
      places: input.places.map((place) => ({
        placeId: place.placeId,
        visitOrder: place.visitOrder,
        ...(place.estimatedArrivalTime === undefined
          ? {}
          : { estimatedArrivalTime: new Date(place.estimatedArrivalTime) }),
        ...(place.moveTimeFromPreviousSeconds === undefined
          ? {}
          : { moveTimeFromPreviousSeconds: place.moveTimeFromPreviousSeconds }),
        ...(place.moveTimeFromPreviousMinutes === undefined
          ? {}
          : { moveTimeFromPreviousMinutes: place.moveTimeFromPreviousMinutes }),
        ...(place.distanceFromPreviousMeters === undefined
          ? {}
          : { distanceFromPreviousMeters: place.distanceFromPreviousMeters }),
      })),
    });
    return { routeId: route.id };
  },

  async change(userId: number, tripId: number, id: number, name?: string) {
    const result = await routeRepository.change(userId, tripId, id, name);
    if (!result.count)
      throw new AppError(
        404,
        ERROR_CODE.NOT_FOUND,
        '저장한 동선을 찾지 못했어요.'
      );
  },

  async list(userId: number, tripId: number) {
    await assertTripOwner(tripId, userId);
    const routes = await routeRepository.findManyByTrip(tripId);
    return Promise.all(
      routes.map(async (route) => ({
        id: route.id,
        name: route.name,
        createdAt: route.createdAt.toISOString(),
        optimizationType: route.optimizationType,
        totalDistanceMeters: route.totalDistanceMeters,
        totalMoveTimeMinutes: route.totalMoveTimeMinutes,
        ...(route.transportType
          ? {
              transportType: route.transportType,
              totalMoveTimeSeconds: route.totalMoveTimeSeconds,
            }
          : {}),
        places: await Promise.all(
          route.places.map(async (item) => ({
            placeId: item.placeId,
            name: (await resolvePlaceData(item.place)).name,
            visitOrder: item.visitOrder,
            estimatedArrivalTime:
              item.estimatedArrivalTime?.toISOString() ?? null,
            moveTimeFromPreviousMinutes: item.moveTimeFromPreviousMinutes,
            ...(item.moveTimeFromPreviousSeconds === null
              ? {}
              : {
                  moveTimeFromPreviousSeconds: item.moveTimeFromPreviousSeconds,
                }),
            distanceFromPreviousMeters: item.distanceFromPreviousMeters,
          }))
        ),
      }))
    );
  },
};
