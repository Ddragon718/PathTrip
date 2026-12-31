import { z } from 'zod';
import { loginSchema, signupSchema } from '../auth/auth.validator.js';

export const profileSchema = z
  .strictObject({
    nickname: signupSchema.shape.nickname,
    profilePhoto: z
      .string()
      .max(512 * 1024, '사진이 너무 커요. 다른 사진을 선택해 주세요.')
      .nullable()
      .optional(),
    avatar: z
      .enum(['plane', 'camera', 'island', 'mountain', 'compass', 'tent'])
      .nullable(),
  })
  .refine((input) => input.avatar === null || input.profilePhoto == null, {
    path: ['profilePhoto'],
    message: '사진과 아이콘 중 하나만 선택해 주세요.',
  });
export const deleteAccountSchema = z.strictObject({
  currentPassword: loginSchema.shape.password,
});
export const changePasswordSchema = z
  .strictObject({
    currentPassword: loginSchema.shape.password,
    password: signupSchema.shape.password,
  })
  .refine((input) => input.currentPassword !== input.password, {
    path: ['password'],
    message: '현재와 다른 비밀번호를 입력해 주세요.',
  });
const kind = z.enum(['travel', 'account']);
export const historyEntrySchema = z.strictObject({
  kind,
  id: z
    .string()
    .regex(/^[1-9]\d{0,9}$/)
    .transform(Number)
    .pipe(z.int32()),
});
export type HistoryEntry = z.infer<typeof historyEntrySchema>;

export const historyQuerySchema = z.strictObject({
  kind,
  trash: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).max(100000).default(1),
});
export type ProfileInput = z.infer<typeof profileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type HistoryQuery = z.infer<typeof historyQuerySchema>;
