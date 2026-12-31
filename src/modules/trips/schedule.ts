import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { ERROR_CODE } from '../../constants/error-code.js';
import { AppError } from '../../utils/AppError.js';
import { databaseIdSchema } from '../shared/schema.validator.js';

const minute = z.number().int().min(0).max(1439);
const day = databaseIdSchema;
const ids = z
  .array(databaseIdSchema)
  .min(1)
  .max(500)
  .refine((a) => a.length === new Set(a).size);
export const scheduleSchema = z
  .discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('departure'),
      day,
      startMinute: minute,
      originId: databaseIdSchema.nullable(),
    }),
    z.strictObject({
      kind: z.literal('assign'),
      day: day.nullable(),
      placeIds: ids,
    }),
    z.strictObject({
      kind: z.literal('visit'),
      day: day.nullable(),
      placeId: databaseIdSchema,
      stayTimeMinutes: z.number().int().min(0).max(1440),
      priority: z.enum(['HIGH', 'MEDIUM', 'LOW']),
      reservationMinute: minute.nullable(),
    }),
  ])
  .refine(
    (p) => p.kind !== 'visit' || p.day !== null || p.reservationMinute === null,
    '예약은 날짜를 선택한 뒤 입력해 주세요.'
  );
type Input = z.infer<typeof scheduleSchema>;
export const span = (start: Date, end: Date) =>
  1 + Math.round((end.getTime() - start.getTime()) / 86400000);

export async function saveSchedule(
  userId: number,
  tripId: number,
  input: Input
) {
  return prisma.$transaction(async (tx) => {
    const [trip] = await tx.$queryRaw<{ start_date: Date; end_date: Date }[]>`
 SELECT start_date,end_date FROM trips WHERE id=${tripId} AND user_id=${userId}
 AND deleted_at IS NULL AND destination_type='DOMESTIC' FOR UPDATE`;
    if (!trip)
      throw new AppError(
        404,
        ERROR_CODE.TRIP_NOT_FOUND,
        '여행을 찾을 수 없어요.'
      );
    if (input.day !== null && input.day > span(trip.start_date, trip.end_date))
      throw new AppError(
        400,
        ERROR_CODE.INVALID_DATE_RANGE,
        '여행 기간 안의 날짜를 선택해 주세요.'
      );
    const placeIds =
      input.kind === 'departure'
        ? input.originId
          ? [input.originId]
          : []
        : input.kind === 'assign'
          ? input.placeIds
          : [input.placeId];
    const where = {
      tripId,
      deletedAt: null,
      googlePlaceId: null,
      id: { in: placeIds },
    };
    if (
      placeIds.length &&
      (await tx.place.count({ where })) !== placeIds.length
    )
      throw new AppError(
        404,
        ERROR_CODE.PLACE_NOT_FOUND,
        '해당 여행에 담은 장소만 선택할 수 있어요.'
      );
    if (input.kind === 'departure') {
      const { day, startMinute, originId } = input;
      await tx.tripDay.upsert({
        where: { tripId_day: { tripId, day } },
        create: { tripId, day, startMinute, originId },
        update: { startMinute, originId },
      });
    } else {
      const data =
        input.kind === 'assign'
          ? {
              visitDay: input.day,
              ...(input.day === null ? { reservationMinute: null } : {}),
            }
          : {
              visitDay: input.day,
              priority: input.priority,
              stayTimeMinutes: input.stayTimeMinutes,
              reservationMinute: input.reservationMinute,
            };
      const result = await tx.place.updateMany({ where, data });
      if (result.count !== placeIds.length)
        throw new AppError(
          409,
          ERROR_CODE.PLACE_ORDER_CHANGED,
          '장소 목록이 바뀌었습니다. 다시 열어 주세요.'
        );
    }
  });
}
