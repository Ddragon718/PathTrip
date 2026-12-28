import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ERROR_CODE } from '../constants/error-code.js';
import { AppError } from '../utils/AppError.js';
import { authRepository } from '../modules/auth/auth.repository.js';

interface AccessTokenPayload extends jwt.JwtPayload {
  sub: string;
  email: string;
  version?: number;
  sid?: string;
}

export const requireAuth: RequestHandler = async (request, _response, next) => {
  const authorization = request.header('authorization');

  if (!authorization?.startsWith('Bearer ')) {
    next(new AppError(401, ERROR_CODE.UNAUTHORIZED, '인증이 필요합니다.'));
    return;
  }

  const token = authorization.slice('Bearer '.length).trim();

  let payload: AccessTokenPayload;
  try {
    payload = jwt.verify(token, env.ACCESS_SECRET) as AccessTokenPayload;
    const userId = Number(payload.sub);
    if (
      !Number.isInteger(userId) ||
      userId <= 0 ||
      userId > 2_147_483_647 ||
      !payload.email ||
      !Number.isSafeInteger(payload.version ?? 0) ||
      (payload.sid !== undefined &&
        (typeof payload.sid !== 'string' ||
          !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(payload.sid)))
    ) {
      throw new Error('Invalid access token payload');
    }
  } catch {
    return next(
      new AppError(
        401,
        ERROR_CODE.UNAUTHORIZED,
        '유효하지 않은 인증 토큰입니다.'
      )
    );
  }
  // Tokens issued before recovery was introduced belong to version zero.
  const id = Number(payload.sub);
  if (
    !(await authRepository.isSessionActive(
      id,
      payload.version ?? 0,
      payload.sid
    ))
  ) {
    return next(
      new AppError(401, ERROR_CODE.UNAUTHORIZED, '다시 로그인해 주세요.')
    );
  }
  request.user = { id, email: payload.email };
  next();
};
