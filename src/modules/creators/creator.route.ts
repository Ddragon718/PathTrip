import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendList, sendSuccess } from '../../utils/response.js';
import { creatorService as service } from './creator.service.js';
import {
  creatorParams,
  bioSchema,
  postText,
  publishPost,
  postsQuery,
  peopleQuery,
  type PostsQuery,
  type PeopleQuery,
} from './creator.dto.js';

export const creatorRouter = Router();
const withId = validate(creatorParams, 'params');
creatorRouter.use(requireAuth);
creatorRouter.get(
  '/posts',
  validate(postsQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { items, meta } = await service.posts(
      req.user!.id,
      req.query as unknown as PostsQuery
    );
    return sendList(res, items, meta);
  })
);
creatorRouter.post(
  '/posts',
  validate(publishPost),
  asyncHandler(async (req, res) =>
    sendSuccess(res, await service.publish(req.user!.id, req.body), 201)
  )
);
creatorRouter.patch(
  '/posts/:id',
  withId,
  validate(postText),
  asyncHandler(async (req, res) =>
    sendSuccess(
      res,
      await service.edit(req.user!.id, Number(req.params.id), req.body)
    )
  )
);
creatorRouter.delete(
  '/posts/:id',
  withId,
  asyncHandler(async (req, res) => {
    await service.remove(req.user!.id, Number(req.params.id));
    return res.status(204).send();
  })
);
creatorRouter.patch(
  '/me',
  validate(bioSchema),
  asyncHandler(async (req, res) =>
    sendSuccess(res, await service.updateBio(req.user!.id, req.body))
  )
);
creatorRouter.get(
  '/:id',
  withId,
  asyncHandler(async (req, res) =>
    sendSuccess(res, await service.profile(req.user!.id, Number(req.params.id)))
  )
);
creatorRouter.get(
  '/:id/people',
  withId,
  validate(peopleQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { items, meta } = await service.people(
      req.user!.id,
      Number(req.params.id),
      req.query as unknown as PeopleQuery
    );
    return sendList(res, items, meta);
  })
);
creatorRouter.put(
  '/:id/follow',
  withId,
  asyncHandler(async (req, res) =>
    sendSuccess(
      res,
      await service.follow(req.user!.id, Number(req.params.id), true)
    )
  )
);
creatorRouter.delete(
  '/:id/follow',
  withId,
  asyncHandler(async (req, res) =>
    sendSuccess(
      res,
      await service.follow(req.user!.id, Number(req.params.id), false)
    )
  )
);
