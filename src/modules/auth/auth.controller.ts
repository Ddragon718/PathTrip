import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response.js';
import { authService, sessionDuration } from './auth.service.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { ERROR_CODE } from '../../constants/error-code.js';
import type { sessionSchema } from './auth.validator.js';
import type { z } from 'zod';
import type { LoginInput, SignupInput } from './auth.validator.js';
import { recoveryService } from './recovery.service.js';
import { recoveryDelivery } from './recovery.mail.js';

const cookieName = 'pathtrip-session';
const cookieOptions = {
  path: '/api/v1/auth',
  httpOnly: true,
  sameSite: 'strict',
  secure: env.NODE_ENV === 'production',
} as const;
function sessionClient(request: Request) {
  const client = request.header('X-PathTrip-Client');
  if (client === 'web') {
    const origin = request.header('origin');
    if (
      !origin ||
      !env.CLIENT_URL.split(',').some((url) => url.trim() === origin)
    ) {
      throw new AppError(
        403,
        ERROR_CODE.FORBIDDEN,
        '등록된 웹 주소에서 로그인해 주세요.'
      );
    }
    return 'web';
  }
  return client === 'mobile' ? 'mobile' : null;
}

function credentials(request: Request) {
  const client = sessionClient(request);
  const body = request.body as z.infer<typeof sessionSchema>;
  const token: unknown =
    client === 'web'
      ? request.cookies[cookieName]
      : client === 'mobile'
        ? body.refreshToken
        : null;
  return {
    client,
    sessionId: body.sessionId,
    token:
      typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token)
        ? token
        : null,
  };
}

// Neither the HTTP result nor its timing should reveal who has an account.
function acceptRecovery(
  response: Response,
  processRequest: () => Promise<void>
) {
  const delivery = recoveryDelivery();
  sendSuccess(response, { delivery }, 202);
  void processRequest().catch(() =>
    console.error('계정 복구 요청을 처리하지 못했습니다.')
  );
}

export const authController = {
  remind(request: Request, response: Response) {
    acceptRecovery(response, () => recoveryService.remind(request.body));
  },

  requestReset(request: Request, response: Response) {
    acceptRecovery(response, () => recoveryService.request(request.body.email));
  },

  async reset(request: Request, response: Response) {
    recoveryDelivery();
    await recoveryService.reset(request.body);
    return sendSuccess(response, { changed: true });
  },

  async signup(request: Request, response: Response) {
    const user = await authService.signup(request.body as SignupInput);
    return sendSuccess(response, user, 201);
  },

  async login(request: Request, response: Response) {
    const client = sessionClient(request);
    const { refreshToken, ...result } = await authService.login(
      request.body as LoginInput,
      !!client
    );
    if (client === 'web' && refreshToken)
      response.cookie(cookieName, refreshToken, {
        ...cookieOptions,
        maxAge: sessionDuration,
      });
    return sendSuccess(
      response,
      client === 'mobile' ? { ...result, refreshToken } : result
    );
  },

  async refresh(request: Request, response: Response) {
    const { client, sessionId, token } = credentials(request);
    if (!token)
      throw new AppError(401, ERROR_CODE.UNAUTHORIZED, '다시 로그인해 주세요.');
    const result = await authService.refresh(sessionId, token);
    if (client === 'web')
      response.cookie(cookieName, token, {
        ...cookieOptions,
        maxAge: sessionDuration,
      });
    return sendSuccess(response, result);
  },

  async logout(request: Request, response: Response) {
    const { client, sessionId, token } = credentials(request);
    if (token) {
      const { count } = await authService.logout(sessionId, token);
      if (client === 'web' && count)
        response.clearCookie(cookieName, cookieOptions);
    }
    return response.status(204).end();
  },
};
