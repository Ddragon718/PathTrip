import { z } from 'zod';

export const POSTGRES_INTEGER_MAX = 2_147_483_647;

// Coarse coverage guard only. A point within this box may still be offshore.
export const pinPosition = z.strictObject({
  latitude: z.number().min(32.9).max(38.7),
  longitude: z.number().min(124.5).max(132.1),
});

export const databaseIdSchema = z
  .number()
  .int()
  .positive()
  .max(POSTGRES_INTEGER_MAX);

export const coercedDatabaseIdSchema = z.coerce
  .number()
  .int()
  .positive()
  .max(POSTGRES_INTEGER_MAX);

export const nonNegativeDatabaseIntegerSchema = z
  .number()
  .int()
  .nonnegative()
  .max(POSTGRES_INTEGER_MAX);
