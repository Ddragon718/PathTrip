import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/response.js';
import { boardService as service } from './board.service.js';
import {
  boardHome,
  boardQuestions,
  boardPage,
  boardQuestion,
  boardAnswer,
  boardPost,
  regionQuerySchema,
  recommendationParamsSchema,
} from './community.dto.js';

// The community router authenticates first and limits aggregate traffic by IP.
const perMember = (limit: number) =>
  rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => String(req.user!.id),
    message: {
      success: false,
      code: 'RATE_LIMITED',
      message: '요청이 많아요. 잠시 후 다시 시도해 주세요.',
    },
  });
const write = perMember(8);
const withId = validate(recommendationParamsSchema, 'params');
const withPage = validate(boardPage, 'query');
export const boardRouter = Router();

boardRouter.get(
  '/home',
  asyncHandler(async (req, res) =>
    sendSuccess(res, await service.home(req.user!.id))
  )
);
boardRouter.put(
  '/home',
  perMember(10),
  validate(boardHome),
  asyncHandler(async (req, res) => {
    await service.setHome(req.user!.id, req.body.regionId);
    res.sendStatus(204);
  })
);
boardRouter.post(
  '/search',
  perMember(10),
  validate(regionQuerySchema),
  asyncHandler(async (req, res) =>
    sendSuccess(res, await service.search(req.body.query))
  )
);
boardRouter.get(
  '/questions',
  validate(boardQuestions, 'query'),
  asyncHandler(async (req, res) =>
    sendSuccess(
      res,
      await service.questions(
        req.user!.id,
        Number(req.query.page),
        String(req.query.regionId)
      )
    )
  )
);
boardRouter.get(
  '/mine',
  withPage,
  asyncHandler(async (req, res) =>
    sendSuccess(
      res,
      await service.questions(req.user!.id, Number(req.query.page))
    )
  )
);
boardRouter.get(
  '/questions/:id/answers',
  withId,
  withPage,
  asyncHandler(async (req, res) =>
    sendSuccess(
      res,
      await service.answers(
        req.user!.id,
        Number(req.params.id),
        Number(req.query.page)
      )
    )
  )
);
boardRouter.post(
  '/questions',
  write,
  validate(boardQuestion),
  asyncHandler(async (req, res) =>
    sendSuccess(
      res,
      await service.ask(req.user!.id, req.body.regionId, req.body.body),
      201
    )
  )
);
boardRouter.post(
  '/questions/:id/answers',
  write,
  withId,
  validate(boardAnswer),
  asyncHandler(async (req, res) =>
    sendSuccess(
      res,
      await service.answer(req.user!.id, Number(req.params.id), req.body.body),
      201
    )
  )
);
boardRouter.delete(
  '/posts/:kind/:id',
  asyncHandler(async (req, res) => {
    await service.remove(req.user!.id, boardPost.parse(req.params));
    res.sendStatus(204);
  })
);
