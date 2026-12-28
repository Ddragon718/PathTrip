import { Router } from 'express';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authController } from './auth.controller.js';
import rateLimit from 'express-rate-limit';
import {
  loginSchema,
  sessionSchema,
  signupSchema,
  findIdSchema,
  requestResetSchema,
  resetPasswordSchema,
} from './auth.validator.js';

export const authRouter = Router();

authRouter.post(
  '/refresh',
  validate(sessionSchema),
  asyncHandler(authController.refresh)
);
authRouter.post(
  '/logout',
  validate(sessionSchema),
  asyncHandler(authController.logout)
);

authRouter.use(
  '/recovery',
  rateLimit({
    windowMs: 15 * 60_000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      success: false,
      code: 'TOO_MANY_REQUESTS',
      message: '계정 찾기 요청이 많아요. 15분 후 다시 시도해 주세요.',
    },
  })
);
authRouter.post('/recovery/id', validate(findIdSchema), authController.remind);
authRouter.post(
  '/recovery/password',
  validate(requestResetSchema),
  authController.requestReset
);
authRouter.post(
  '/recovery/reset',
  validate(resetPasswordSchema),
  asyncHandler(authController.reset)
);

authRouter.post(
  '/signup',
  validate(signupSchema),
  asyncHandler(authController.signup)
);
authRouter.post(
  '/login',
  validate(loginSchema),
  asyncHandler(authController.login)
);
