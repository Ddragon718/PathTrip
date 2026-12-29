import { z } from 'zod';
import {
  coercedDatabaseIdSchema,
  databaseIdSchema,
  pinPosition,
} from '../shared/schema.validator.js';
import { googlePlaceIdSchema } from '../discovery/discovery.dto.js';

const placeCategory = z.enum([
  'RESTAURANT',
  'CAFE',
  'TOURIST_SPOT',
  'HOTEL',
  'PHOTO_SPOT',
  'ETC',
]);
const placePriority = z.enum(['HIGH', 'MEDIUM', 'LOW']);

export const tripIdParamsSchema = z.object({
  tripId: coercedDatabaseIdSchema,
});

export const placeIdParamsSchema = z.object({
  placeId: coercedDatabaseIdSchema,
});

const accessNote = z.string().trim().min(1).max(1000);
const placeFields = z
  .object({
    name: z.string().trim().min(1).max(150),
    googlePlaceId: googlePlaceIdSchema.optional(),
    category: placeCategory,
    address: z.string().trim().min(1).max(300).optional(),
    isMapPin: z.literal(true).optional(),
    accessNote: accessNote.optional(),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    priority: placePriority.default('MEDIUM'),
    stayTimeMinutes: z.number().int().min(0).max(1440).default(60),
  })
  .strict();
function validPin(p: z.infer<typeof placeFields>) {
  if (!p.isMapPin) return p.accessNote === undefined;
  return (
    !p.googlePlaceId &&
    pinPosition.safeParse({ latitude: p.latitude, longitude: p.longitude })
      .success
  );
}
export const createPlaceSchema = placeFields.refine(
  validPin,
  '국내 지도에서 핀 위치를 확인해 주세요.'
);

// This endpoint is for the domestic picker only. Do not accept Google content.
export const batchPlaceSchema = z.strictObject({
  places: z
    .array(
      placeFields
        .omit({ googlePlaceId: true })
        .refine(validPin, '국내 지도에서 핀 위치를 확인해 주세요.')
    )
    .min(1)
    .max(500),
});
export type BatchPlaceInput = z.infer<typeof batchPlaceSchema>;

const placeIds = z
  .array(databaseIdSchema)
  .min(2)
  .max(500)
  .refine((ids) => new Set(ids).size === ids.length, '중복된 장소가 있어요.');
export const reorderPlacesSchema = z
  .strictObject({
    previousPlaceIds: placeIds,
    placeIds,
  })
  .refine(({ previousPlaceIds, placeIds }) => {
    const current = new Set(previousPlaceIds);
    return (
      placeIds.length === current.size &&
      placeIds.every((id) => current.has(id))
    );
  }, '모든 장소를 한 번씩 포함해 주세요.');
export type ReorderPlacesInput = z.infer<typeof reorderPlacesSchema>;

export const updatePlaceSchema = z
  .object({
    name: z.string().trim().min(1).max(150).optional(),
    category: placeCategory.optional(),
    address: z.string().trim().min(1).max(300).nullable().optional(),
    accessNote: accessNote.nullable().optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    priority: placePriority.optional(),
    stayTimeMinutes: z.number().int().min(0).max(1440).optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    '수정할 값을 하나 이상 입력해야 합니다.'
  );

export type CreatePlaceInput = z.infer<typeof createPlaceSchema>;
export type UpdatePlaceInput = z.infer<typeof updatePlaceSchema>;
