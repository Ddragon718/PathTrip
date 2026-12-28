import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response.js';
import { authService } from './auth.service.js';
import type { LoginInput, SignupInput } from './auth.validator.js';
import { recoveryService } from './recovery.service.js';
import { recoveryDelivery } from './recovery.mail.js';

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
    const result = await authService.login(request.body as LoginInput);
    return sendSuccess(response, result);
  },
};
