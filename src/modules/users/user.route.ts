import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { userController } from './user.controller.js';
import { validate } from '../../middlewares/validate.middleware.js';
import rateLimit from 'express-rate-limit';
import {
  profileSchema,
  changePasswordSchema,
  historyQuerySchema,
  historyEntrySchema,
} from './user.validator.js';

export const userRouter = Router();

userRouter.get('/me', requireAuth, asyncHandler(userController.getMe));
userRouter.patch(
  '/me',
  requireAuth,
  validate(profileSchema),
  asyncHandler(userController.updateProfile)
);
userRouter.patch(
  '/me/password',
  requireAuth,
  rateLimit({
    windowMs: 15 * 60_000,
    limit: 10,
    keyGenerator: (request) => String(request.user!.id),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      success: false,
      code: 'TOO_MANY_REQUESTS',
      message: '요청이 많아요. 15분 후 다시 시도해 주세요.',
    },
  }),
  validate(changePasswordSchema),
  asyncHandler(userController.changePassword)
);
userRouter.get(
  '/me/history',
  requireAuth,
  validate(historyQuerySchema, 'query'),
  asyncHandler(userController.history)
);
userRouter.delete(
  '/me/history/:kind/:id',
  requireAuth,
  validate(historyEntrySchema, 'params'),
  asyncHandler(userController.moveHistory(false))
);
userRouter.post(
  '/me/history/:kind/:id/restore',
  requireAuth,
  validate(historyEntrySchema, 'params'),
  asyncHandler(userController.moveHistory(true))
);
