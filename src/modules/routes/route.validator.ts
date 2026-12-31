import { z } from 'zod';
import {
  coercedDatabaseIdSchema,
  databaseIdSchema,
  nonNegativeDatabaseIntegerSchema,
} from '../shared/schema.validator.js';

export const tripIdParamsSchema = z.object({
  tripId: coercedDatabaseIdSchema,
});

const roadMode = z.enum(['CAR', 'WALK', 'BICYCLE']);
export const navigationSchema = z
  .object({
    placeId: databaseIdSchema,
    transportType: roadMode,
    origin: z
      .object({
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
      })
      .strict(),
  })
  .strict();
export type NavigationInput = z.infer<typeof navigationSchema>;

export const transitSchema = navigationSchema.extend({
  transportType: z.enum(['BUS', 'SUBWAY', 'MIXED']),
});
export type TransitInput = z.infer<typeof transitSchema>;

export const recommendRouteSchema = z
  .object({
    placeIds: z
      .array(databaseIdSchema)
      .min(2)
      .max(500)
      .refine((a) => new Set(a).size === a.length)
      .optional(),
    originId: databaseIdSchema.optional(),
    startTime: z.string().datetime({ offset: true }),
    transportType: z.enum(['CAR', 'PUBLIC_TRANSIT', 'BICYCLE', 'WALK']),
    optimizationType: z.enum([
      'DISTANCE',
      'TIME',
      'FOOD',
      'CAFE',
      'TOUR',
      'PHOTO',
      'MANUAL',
    ]),
  })
  .strict();

export const savedRouteParams = tripIdParamsSchema.extend({
  routeId: coercedDatabaseIdSchema,
});
export const renameRouteSchema = z.strictObject({
  name: z.string().trim().min(1).max(150),
});

const savedRoutePlaceSchema = z
  .object({
    placeId: databaseIdSchema,
    visitOrder: databaseIdSchema,
    estimatedArrivalTime: z.string().datetime({ offset: true }).optional(),
    moveTimeFromPreviousSeconds: nonNegativeDatabaseIntegerSchema.optional(),
    moveTimeFromPreviousMinutes: nonNegativeDatabaseIntegerSchema.optional(),
    distanceFromPreviousMeters: nonNegativeDatabaseIntegerSchema.optional(),
  })
  .strict();

export const saveRouteSchema = z
  .object({
    name: z.string().trim().min(1).max(150).optional(),
    optimizationType: z.enum([
      'DISTANCE',
      'TIME',
      'FOOD',
      'CAFE',
      'TOUR',
      'PHOTO',
      'MANUAL',
    ]),
    totalDistanceMeters: nonNegativeDatabaseIntegerSchema,
    transportType: roadMode.optional(),
    totalMoveTimeSeconds: nonNegativeDatabaseIntegerSchema.optional(),
    totalMoveTimeMinutes: nonNegativeDatabaseIntegerSchema,
    places: z.array(savedRoutePlaceSchema).min(2).max(500),
  })
  .strict()
  .superRefine((value, context) => {
    const seconds = value.places.map((p) => p.moveTimeFromPreviousSeconds);
    if (
      value.transportType ||
      value.totalMoveTimeSeconds !== undefined ||
      seconds.some((s) => s !== undefined)
    ) {
      if (
        !value.transportType ||
        seconds.some((s) => s === undefined) ||
        value.places.find((p) => p.visitOrder === 1)
          ?.moveTimeFromPreviousSeconds !== 0 ||
        seconds.reduce<number>((sum, s) => sum + (s ?? 0), 0) !==
          value.totalMoveTimeSeconds
      ) {
        context.addIssue({
          code: 'custom',
          path: ['places'],
          message: '구간별 이동 시간과 전체 이동 시간을 확인해 주세요.',
        });
      }
    }
    const placeIds = new Set(value.places.map((place) => place.placeId));
    const orders = value.places
      .map((place) => place.visitOrder)
      .sort((a, b) => a - b);
    if (placeIds.size !== value.places.length) {
      context.addIssue({
        code: 'custom',
        path: ['places'],
        message: '장소는 중복될 수 없습니다.',
      });
    }
    if (orders.some((order, index) => order !== index + 1)) {
      context.addIssue({
        code: 'custom',
        path: ['places'],
        message: '방문 순서는 1부터 빠짐없이 이어져야 합니다.',
      });
    }
  });

export type RecommendRouteInput = z.infer<typeof recommendRouteSchema>;
export type SaveRouteInput = z.infer<typeof saveRouteSchema>;
