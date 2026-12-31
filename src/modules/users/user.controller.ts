import type { Request, Response } from 'express';
import { ERROR_CODE } from '../../constants/error-code.js';
import { AppError } from '../../utils/AppError.js';
import { sendSuccess } from '../../utils/response.js';
import { userService } from './user.service.js';
import type { HistoryQuery, HistoryEntry } from './user.validator.js';

function id(request: Request) {
  if (!request.user)
    throw new AppError(401, ERROR_CODE.UNAUTHORIZED, '인증이 필요합니다.');
  return request.user.id;
}

export const userController = {
  async getMe(request: Request, response: Response) {
    const user = await userService.getMe(id(request));
    return sendSuccess(response, user);
  },
  async updateProfile(request: Request, response: Response) {
    return sendSuccess(
      response,
      await userService.updateProfile(id(request), request.body)
    );
  },
  async deleteAccount(request: Request, response: Response) {
    await userService.deleteAccount(id(request), request.body.currentPassword);
    return response.status(204).send();
  },
  async changePassword(request: Request, response: Response) {
    return sendSuccess(
      response,
      await userService.changePassword(id(request), request.body)
    );
  },
  moveHistory(restore: boolean) {
    return async (request: Request, response: Response) => {
      const entry = request.params as unknown as HistoryEntry;
      return sendSuccess(
        response,
        await userService.moveHistory(id(request), entry, restore)
      );
    };
  },
  async history(request: Request, response: Response) {
    return sendSuccess(
      response,
      await userService.history(
        id(request),
        request.query as unknown as HistoryQuery
      )
    );
  },
};
