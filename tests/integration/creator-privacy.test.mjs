import assert from 'node:assert/strict';
import test from 'node:test';
import { withLocalClients } from './local-clients.mjs';
import { prisma } from '../../dist/lib/prisma.js';

test('책갈피·피드·프로필 모두 비공개와 양방향 차단을 적용하고 신고는 중복 접수하지 않는다', () =>
  withLocalClients(async ({ owner, other, tripId, places }) => {
    const { api, user } = owner,
      reader = other.api;
    const input = {
      tripId,
      region: '인천',
      title: '바다로',
      description: '펼쳐지는 해변',
      stops: places.map(({ id, name }) => ({ placeId: id, name })),
    };
    const { id } = await api.publishPost(input);
    await assert.rejects(api.setBlocked(other.user.id, true), { status: 404 });
    await reader.setFollowing(user.id, true);
    await api.setFollowing(other.user.id, true);
    const lookup = async () =>
      (await reader.creatorPostLookup([id])).items.map((p) => p.id);
    assert.deepEqual(await lookup(), [id]);
    await assert.rejects(api.reportContent('POST', id, '신고'), {
      status: 404,
    });
    await reader.reportContent('POST', id, '스팸');
    await reader.reportContent('POST', id, '스팸');
    assert.equal(
      await prisma.socialReport.count({
        where: { reporterId: other.user.id, targetId: id, targetType: 'POST' },
      }),
      1
    );
    await api.updateChannelPrivacy(true);
    await api.updateCreatorBio('비공개 소개');
    await assert.rejects(reader.creatorProfile(user.id), { status: 404 });
    await assert.rejects(reader.creatorPeople(user.id, 'following'), {
      status: 404,
    });
    await assert.rejects(api.publishPost(input), { status: 403 });
    assert.deepEqual(await lookup(), []);
    assert.equal((await api.creatorPosts(user.id)).items[0].id, id);
    assert.equal((await reader.creatorPosts('following')).meta.total, 0);
    assert.equal(
      (await reader.creatorProfile(other.user.id)).followingCount,
      0
    );
    await api.updateChannelPrivacy(false);
    assert.deepEqual(await lookup(), [id]);
    await assert.rejects(reader.setBlocked(other.user.id, true), {
      status: 400,
    });
    await reader.setBlocked(user.id, true);
    assert.deepEqual(await lookup(), []);
    assert.deepEqual(
      (await reader.blockedUsers()).map((person) => person.id),
      [user.id]
    );
    await assert.rejects(reader.creatorProfile(user.id), { status: 404 });
    await assert.rejects(api.creatorProfile(other.user.id), { status: 404 });
    await assert.rejects(api.setFollowing(other.user.id, true), {
      status: 404,
    });
    await reader.setBlocked(user.id, false);
    assert.deepEqual(await lookup(), [id]);
    assert.equal((await api.creatorProfile(user.id)).followerCount, 0);
    assert.equal((await reader.creatorProfile(other.user.id)).followerCount, 0);
    await api.deletePost(id);
    assert.deepEqual(await lookup(), []);
  }));

test('검색과 정렬을 페이지 분할 전에 적용하고 숨김 처리는 관리자만 수행한다', () =>
  withLocalClients(async ({ owner, other, account, tripId, places }) => {
    const { api } = owner;
    const viewer = other.api;
    const admin = await account();
    await prisma.user.update({
      where: { id: admin.user.id },
      data: { role: 'ADMIN' },
    });
    const term = owner.user.nickname;
    const input = {
      tripId,
      region: '인천',
      title: '해변',
      description: '일몰 감상',
      stops: places.map(({ id, name }) => ({ placeId: id, name })),
    };
    const ids = [];
    for (let i = 0; i < 11; i++) {
      const post = await api.publishPost({ ...input, title: '글 ' + i });
      ids.push(post.id);
    }
    const sorted = async (page, oldest) =>
      viewer.creatorPosts('all', page, { query: term, oldest });
    assert.deepEqual(
      (await sorted(2, false)).items.map((x) => x.id),
      [ids[0]]
    );
    assert.deepEqual(
      (await sorted(2, true)).items.map((x) => x.id),
      [ids[10]]
    );
    const id = ids[0];
    await api.updateChannelPrivacy(true);
    assert.equal((await sorted(1, true)).meta.total, 0);
    await api.updateChannelPrivacy(false);
    await viewer.reportContent('POST', id, '스팸 신고입니다');
    const [report] = (await viewer.reports()).items;
    assert.equal(report.status, 'PENDING');
    assert.equal('content' in report, false);
    assert.equal((await api.reports()).meta.total, 0);
    await assert.rejects(viewer.reports('pending'), { status: 403 });
    await assert.rejects(viewer.resolveReport(report.id, 'REMOVED'), {
      status: 403,
    });
    let queued;
    for (let page = 1; ; page++) {
      const result = await admin.api.reports('pending', page);
      queued = result.items.find((x) => x.id === report.id);
      if (queued || page >= result.meta.totalPages) break;
    }
    assert.match(queued.content, /일몰 감상/);
    assert.equal('reporterId' in queued, false);
    await admin.api.resolveReport(report.id, 'REMOVED');
    assert.equal((await viewer.reports()).items[0].status, 'REMOVED');
    await assert.rejects(admin.api.resolveReport(report.id, 'DISMISSED'), {
      status: 404,
    });
    assert.equal((await viewer.creatorPostLookup([id])).meta.total, 0);
    assert.equal((await sorted(1, true)).meta.total, 10);
    assert.equal((await api.creatorProfile(owner.user.id)).postCount, 10);
    await viewer.reportContent('POST', ids[1], '내용을 확인해 주세요');
    const [next] = (await viewer.reports()).items;
    await admin.api.resolveReport(next.id, 'DISMISSED');
    assert.equal((await viewer.reports()).items[0].status, 'DISMISSED');
    assert.equal((await viewer.creatorPostLookup([ids[1]])).meta.total, 1);
  }));
