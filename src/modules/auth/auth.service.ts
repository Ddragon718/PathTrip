import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { checkNicknameConflict } from '../users/nickname.js';
import { Prisma, type UserRole } from '@prisma/client';
import bcrypt from 'bcrypt';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { ERROR_CODE } from '../../constants/error-code.js';
import { AppError } from '../../utils/AppError.js';
import { authRepository } from './auth.repository.js';
import type { LoginInput, SignupInput } from './auth.validator.js';

const publicUser = (user: {
  id: number;
  email: string;
  nickname: string;
  avatar: string | null;
  profilePhoto: string | null;
  role: UserRole;
}) => ({
  id: user.id,
  email: user.email,
  nickname: user.nickname,
  avatar: user.avatar,
  profilePhoto: user.profilePhoto,
  role: user.role,
});

export const sessionDuration = 30 * 24 * 60 * 60 * 1000;

function signAccess(
  user: { id: number; email: string; sessionVersion: number },
  sid?: string
) {
  return jwt.sign(
    {
      email: user.email,
      version: user.sessionVersion,
      ...(sid ? { sid } : {}),
    },
    env.ACCESS_SECRET,
    {
      subject: String(user.id),
      expiresIn: env.ACCESS_EXPIRES_IN as NonNullable<SignOptions['expiresIn']>,
    }
  );
}

const digest = (token: string) =>
  createHash('sha256').update(token).digest('hex');

export const authService = {
  async refresh(sessionId: string, refreshToken: string) {
    const now = new Date();
    const user = await authRepository.renewSession(
      sessionId,
      digest(refreshToken),
      now,
      new Date(now.getTime() + sessionDuration)
    );
    if (!user)
      throw new AppError(
        401,
        ERROR_CODE.UNAUTHORIZED,
        '로그인이 만료됐어요. 다시 로그인해 주세요.'
      );
    return { accessToken: signAccess(user, sessionId) };
  },

  logout(sessionId: string, refreshToken: string) {
    return authRepository.revokeSession(sessionId, digest(refreshToken));
  },

  async signup(input: SignupInput) {
    const existingUser = await authRepository.findUserByEmail(input.email);
    if (existingUser) {
      throw new AppError(
        409,
        ERROR_CODE.EMAIL_ALREADY_EXISTS,
        '이미 가입된 이메일입니다.'
      );
    }

    const passwordHash = await bcrypt.hash(
      input.password,
      env.BCRYPT_SALT_ROUNDS
    );

    try {
      const user = await authRepository.createUser({
        email: input.email,
        passwordHash,
        nickname: input.nickname,
      });
      return publicUser(user);
    } catch (error) {
      checkNicknameConflict(error);
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new AppError(
          409,
          ERROR_CODE.EMAIL_ALREADY_EXISTS,
          '이미 가입된 이메일입니다.'
        );
      }
      throw error;
    }
  },

  async login(input: LoginInput, remember = false) {
    const user = await authRepository.findUserByEmail(input.email);
    const isValid = user
      ? await bcrypt.compare(input.password, user.passwordHash)
      : false;

    if (!user || !isValid) {
      throw new AppError(
        401,
        ERROR_CODE.INVALID_CREDENTIALS,
        '이메일 또는 비밀번호가 올바르지 않습니다.'
      );
    }

    const session = remember
      ? {
          sessionId: randomUUID(),
          refreshToken: randomBytes(32).toString('base64url'),
        }
      : undefined;
    const accessToken = signAccess(user, session?.sessionId);
    await authRepository.recordLogin(
      user.id,
      session
        ? {
            id: session.sessionId,
            sessionVersion: user.sessionVersion,
            tokenHash: digest(session.refreshToken),
            expiresAt: new Date(Date.now() + sessionDuration),
          }
        : undefined
    );
    return { accessToken, user: publicUser(user), ...session };
  },
};
