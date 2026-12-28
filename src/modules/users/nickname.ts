import { Prisma } from '@prisma/client';
import { ERROR_CODE } from '../../constants/error-code.js';
import { AppError } from '../../utils/AppError.js';

export function checkNicknameConflict(error: unknown) {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002' &&
    Array.isArray(error.meta?.target) &&
    error.meta.target.includes('nickname_key')
  ) {
    throw new AppError(
      409,
      ERROR_CODE.NICKNAME_ALREADY_EXISTS,
      '이미 사용 중인 닉네임이에요. 다른 닉네임을 입력해 주세요.'
    );
  }
}
