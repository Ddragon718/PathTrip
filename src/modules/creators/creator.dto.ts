import { z } from 'zod';
import {
  coercedDatabaseIdSchema,
  databaseIdSchema,
} from '../shared/schema.validator.js';

export const creatorParams = z.strictObject({ id: coercedDatabaseIdSchema });
export const bioSchema = z.strictObject({ bio: z.string().trim().max(120) });
export const postText = z.strictObject({
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(1500),
});
export const publishPost = postText.extend({
  tripId: databaseIdSchema,
  routeId: databaseIdSchema.optional(),
  region: z.string().min(1).max(100),
  stops: z
    .array(
      z.strictObject({
        placeId: databaseIdSchema,
        name: z.string().min(1).max(150),
      })
    )
    .min(2)
    .max(500),
});
const paging = {
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limit: z.coerce.number().int().min(1).max(30).default(10),
};
export const postsQuery = z
  .strictObject({
    ...paging,
    authorId: coercedDatabaseIdSchema.optional(),
    scope: z.enum(['all', 'following']).default('all'),
  })
  .refine((q) => !q.authorId || q.scope === 'all');
export const peopleQuery = z.strictObject({
  ...paging,
  kind: z.enum(['followers', 'following']),
});
export type PostsQuery = z.infer<typeof postsQuery>;
export type PeopleQuery = z.infer<typeof peopleQuery>;
export type PublishPost = z.infer<typeof publishPost>;
export type PostText = z.infer<typeof postText>;
export type BioInput = z.infer<typeof bioSchema>;
