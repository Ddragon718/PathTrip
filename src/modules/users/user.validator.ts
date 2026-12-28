import { z } from 'zod';
import { loginSchema, signupSchema } from '../auth/auth.validator.js';

export const profileSchema = z.strictObject({
  nickname: signupSchema.shape.nickname,
  avatar: z
    .enum(['plane', 'camera', 'island', 'mountain', 'compass', 'tent'])
    .nullable(),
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
export const historyQuerySchema = z.strictObject({
  kind: z.enum(['travel', 'account']),
  page: z.coerce.number().int().min(1).max(100000).default(1),
});
export type ProfileInput = z.infer<typeof profileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type HistoryQuery = z.infer<typeof historyQuerySchema>;
