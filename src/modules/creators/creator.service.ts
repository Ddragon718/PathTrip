import { ERROR_CODE } from '../../constants/error-code.js';
import { AppError } from '../../utils/AppError.js';
import { creatorRepository as repo } from './creator.repository.js';
import type {
  BioInput,
  PeopleQuery,
  PostsQuery,
  PostText,
  PublishPost,
} from './creator.dto.js';

async function profile(viewer: number, id: number) {
  const row = await repo.profile(viewer, id);
  if (!row)
    throw new AppError(
      404,
      ERROR_CODE.USER_NOT_FOUND,
      '크리에이터를 찾을 수 없어요.'
    );
  return {
    id: row.id,
    nickname: row.nickname,
    avatar: row.avatar,
    bio: row.creatorBio ?? '',
    isFollowing: row.followers.length > 0,
    postCount: row._count.creatorPosts,
    followerCount: row._count.followers,
    followingCount: row._count.following,
  };
}
function checkWrite(result: { count: number }) {
  if (!result.count)
    throw new AppError(
      404,
      ERROR_CODE.NOT_FOUND,
      '수정하거나 삭제할 게시물이 없어요.'
    );
}
function paginate<T>(
  result: { items: T[]; total: number },
  { page, limit }: PostsQuery | PeopleQuery
) {
  const { items, total } = result;
  return {
    items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export const creatorService = {
  profile,
  async updateBio(userId: number, input: BioInput) {
    await repo.updateBio(userId, input.bio);
    return profile(userId, userId);
  },
  async follow(viewer: number, id: number, enabled: boolean) {
    if (viewer === id)
      throw new AppError(
        400,
        ERROR_CODE.INVALID_INPUT,
        '나를 팔로우할 수 없어요.'
      );
    if (enabled) {
      await profile(viewer, id);
      await repo.follow(viewer, id);
    } else await repo.unfollow(viewer, id);
    return { isFollowing: enabled };
  },
  async people(viewer: number, id: number, query: PeopleQuery) {
    await profile(viewer, id);
    return paginate(await repo.people(id, query), query);
  },
  async posts(viewer: number, query: PostsQuery) {
    return paginate(await repo.posts(viewer, query), query);
  },
  async publish(userId: number, input: PublishPost) {
    const { tripId, routeId, title, description, stops } = input;
    const source = await repo.source(userId, tripId, routeId);
    if (!source)
      throw new AppError(
        404,
        ERROR_CODE.TRIP_NOT_FOUND,
        '내 국내 여행을 선택해 주세요.'
      );
    const byId = new Map(source.places.map((p) => [p.id, p]));
    const places = routeId
      ? source.routes[0]?.places.map((p) => byId.get(p.placeId))
      : source.places;
    // Only publish the exact public fields the author saw, from server-owned data.
    if (
      !places ||
      source.region !== input.region ||
      places.length !== stops.length ||
      places.some(
        (p, i) =>
          !p ||
          p.googlePlaceId ||
          p.id !== stops[i]?.placeId ||
          p.name !== stops[i]?.name
      )
    ) {
      throw new AppError(
        409,
        ERROR_CODE.PLACE_ORDER_CHANGED,
        '공유할 동선이 바뀌었어요. 여행과 장소를 다시 확인해 주세요.'
      );
    }
    return repo.publish({
      authorId: userId,
      tripId,
      title,
      description,
      region: source.region,
      stops: places.map((p) => p!.name),
    });
  },
  async edit(userId: number, id: number, input: PostText) {
    checkWrite(await repo.updatePost(userId, id, input));
    return { id };
  },
  async remove(userId: number, id: number) {
    checkWrite(await repo.removePost(userId, id));
  },
};
