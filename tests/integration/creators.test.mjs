import assert from 'node:assert/strict';
import test from 'node:test';
import { withLocalClients } from './local-clients.mjs';

test('내 동선만 명시적으로 공개하고 두 회원의 피드, 팔로우, 수정·삭제 권한을 분리한다', () =>
  withLocalClients(async ({ owner, other, tripId, places, baseUrl }) => {
    const { user, api } = owner;
    const reader = other.api;
    const id = user.id;
    const stops = places.map((p) => ({ placeId: p.id, name: p.name }));
    const input = {
      tripId,
      region: '인천',
      title: '바다로',
      description: '공원에서 시작해요.',
      stops,
    };
    assert.equal((await fetch(baseUrl + '/api/v1/creators/posts')).status, 401);
    await assert.rejects(reader.creatorProfile(id), { status: 404 });
    await assert.rejects(reader.publishPost(input), { status: 404 });
    await assert.rejects(
      api.publishPost({ ...input, stops: stops.slice().reverse() }),
      { status: 409 }
    );
    await assert.rejects(
      api.publishPost({
        ...input,
        stops: [{ ...stops[0], name: '변조' }, ...stops.slice(1)],
      }),
      { status: 409 }
    );
    await assert.rejects(api.publishPost({ ...input, region: '다른 지역' }), {
      status: 409,
    });
    await assert.rejects(
      api.publishPost({ ...input, authorId: other.user.id }),
      { status: 400 }
    );
    await assert.rejects(api.setFollowing(id, true), { status: 400 });
    const post = await api.publishPost(input);
    await api.updateCreatorBio('걷는 여행을 좋아해요');
    const profile = await reader.creatorProfile(id);
    assert.equal(profile.bio, '걷는 여행을 좋아해요');
    assert.equal(profile.postCount, 1);
    assert.equal(profile.followerCount, 0);
    assert.equal('email' in profile, false);
    assert.equal('profilePhoto' in profile, false);
    assert.equal((await reader.creatorPosts('following')).meta.total, 0);
    await Promise.all([
      reader.setFollowing(id, true),
      reader.setFollowing(id, true),
    ]);
    assert.equal((await reader.creatorProfile(id)).followerCount, 1);
    assert.equal((await reader.creatorProfile(id)).isFollowing, true);
    assert.equal(
      (await reader.creatorProfile(other.user.id)).followingCount,
      1
    );
    assert.deepEqual(
      (await api.creatorPeople(id, 'followers')).items.map((p) => p.id),
      [other.user.id]
    );
    assert.deepEqual(
      (await reader.creatorPeople(other.user.id, 'following')).items.map(
        (p) => p.id
      ),
      [id]
    );
    const [published] = (await reader.creatorPosts('following')).items;
    assert.deepEqual(Object.keys(published).sort(), [
      'author',
      'createdAt',
      'description',
      'id',
      'region',
      'stops',
      'title',
    ]);
    assert.deepEqual(Object.keys(published.author).sort(), [
      'avatar',
      'id',
      'nickname',
    ]);
    assert.deepEqual(
      published.stops,
      stops.map((s) => s.name)
    );
    const text = { title: '새 제목', description: '새 설명' };
    await assert.rejects(reader.editPost(post.id, text), { status: 404 });
    await assert.rejects(reader.deletePost(post.id), { status: 404 });
    await api.editPost(post.id, text);
    assert.equal(
      (await reader.creatorPosts(id)).items[0].description,
      text.description
    );
    await reader.setFollowing(id, false);
    assert.equal((await reader.creatorPosts('following')).meta.total, 0);
    assert.equal((await api.creatorProfile(id)).followerCount, 0);
    await api.deletePost(post.id);
    assert.equal((await reader.creatorPosts(id)).meta.total, 0);

    const order = stops.slice().reverse();
    const { routeId } = await api.saveRoute(tripId, {
      optimizationType: 'MANUAL',
      totalDistanceMeters: 300,
      totalMoveTimeMinutes: 5,
      places: order.map(({ placeId }, i) => ({ placeId, visitOrder: i + 1 })),
    });
    await assert.rejects(api.publishPost({ ...input, routeId }), {
      status: 409,
    });
    await api.publishPost({ ...input, routeId, stops: order });
    const summary = (await api.listTrips()).items[0];
    assert.equal(summary.placeCount, places.length);
    assert.equal('places' in summary, false);
    await api.deletePlace(order[0].placeId);
    assert.equal(
      (await api.listTrips()).items[0].placeCount,
      places.length - 1
    );
    await assert.rejects(api.publishPost({ ...input, routeId, stops: order }), {
      status: 409,
    });
    assert.deepEqual(
      (await reader.creatorPosts(id)).items[0].stops,
      order.map((s) => s.name)
    );
    await assert.rejects(reader.deleteTrip(tripId), { status: 403 });
    assert.equal((await api.getTrip(tripId)).id, tripId);
    await api.deleteTrip(tripId);
    assert.equal((await api.listTrips()).meta.total, 0);
    await assert.rejects(api.getTrip(tripId), {
      status: 404,
      code: 'TRIP_NOT_FOUND',
    });
    await assert.rejects(api.deleteTrip(tripId), {
      status: 404,
      code: 'TRIP_NOT_FOUND',
    });
    assert.equal((await reader.creatorPosts(id)).meta.total, 0);
    assert.equal((await reader.creatorProfile(id)).postCount, 0);
    await api.restoreTrip(tripId);
    assert.equal((await reader.creatorProfile(id)).postCount, 1);
    assert.equal((await api.listRoutes(tripId))[0].id, routeId);
    assert.equal((await api.getTrip(tripId)).places.length, places.length - 1);
  }));
