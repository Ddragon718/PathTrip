import { z } from 'zod';

const bcryptPassword = z
  .string()
  .refine(
    (value) => Buffer.byteLength(value, 'utf8') <= 72,
    '비밀번호는 UTF-8 기준 72바이트 이하여야 합니다.'
  );

const email = z
  .string()
  .trim()
  .max(254)
  .email('올바른 이메일 형식이어야 합니다.')
  .toLowerCase();
const nickname = z
  .string()
  .trim()
  .min(2, '닉네임을 두 글자 이상 입력해 주세요.')
  .max(30);
const newPassword = bcryptPassword
  .refine(
    (value) => Array.from(value).length >= 8,
    '비밀번호는 8자 이상이어야 합니다.'
  )
  .regex(/[\p{P}\p{S}]/u, '비밀번호에 특수문자를 하나 이상 넣어 주세요.');

export const signupSchema = z
  .object({
    email,
    password: newPassword,
    nickname,
  })
  .strict();

export const loginSchema = z
  .object({
    email,
    password: bcryptPassword.min(1).max(72),
  })
  .strict();

export const sessionSchema = z.strictObject({
  sessionId: z.uuid(),
  refreshToken: z
    .string()
    .regex(/^[A-Za-z0-9_-]{43}$/)
    .optional(),
});

export const findIdSchema = z.strictObject({
  nickname,
  emailPrefix: z.string().trim().max(64).toLowerCase().optional(),
});
export const requestResetSchema = z.strictObject({ email });
export const resetPasswordSchema = z.strictObject({
  email,
  code: z
    .string()
    .trim()
    .regex(/^\d{8}$/, '인증번호 8자리를 입력해 주세요.'),
  password: newPassword,
});
export type FindIdInput = z.infer<typeof findIdSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
