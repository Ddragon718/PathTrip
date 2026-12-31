import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { withLocalClients } from './local-clients.mjs';
import { prisma } from '../../dist/lib/prisma.js';
import { regionClient } from '../../dist/modules/community/region.client.js';

test('동네 설정과 질문·답변은 공개 범위, 방문 만료, 차단 및 삭제를 함께 적용한다', (t) =>
  withLocalClients(async ({ owner, other, account }) => {
    const a = owner.api,
      b = other.api;
    const region = { id: 'test_' + randomUUID(), label: '테스트 인천' };
    const id = region.id;
    const notFound = { status: 404 };
    const search = t.mock.method(regionClient, 'resolve', async (query) => {
      assert.equal(query, '인천');
      return region;
    });
    try {
      assert.equal(await b.myNeighborhood(), null);
      await assert.rejects(b.setNeighborhood(id), notFound);
      await assert.rejects(a.askQuestion(id, '질문 내용'), notFound);
      assert.deepEqual(await b.searchNeighborhood(' 인천 '), region);
      assert.deepEqual(await b.searchNeighborhood('인천'), region);
      assert.equal(search.mock.callCount(), 2);
      assert.equal(await b.myNeighborhood(), null);
      await b.setNeighborhood(id);
      assert.deepEqual(await b.myNeighborhood(), region);
      assert.equal(await a.myNeighborhood(), null);
      await assert.rejects(a.questions(id, 0), { status: 400 });
      await assert.rejects(a.askQuestion(id, '  가 '), { status: 400 });
      await assert.rejects(a.askQuestion(id, '가'.repeat(1001)), {
        status: 400,
      });
      const question = await a.askQuestion(id, '  바다로 가는 길이 있나요?  ');
      const theirs = await b.askQuestion(id, '카페 추천해 주세요.');
      const mine = await a.myQuestions();
      assert.deepEqual(
        mine.items.map((x) => x.id),
        [question.id]
      );
      assert.equal(mine.items[0].body, '바다로 가는 길이 있나요?');
      assert.equal(mine.items[0].mine, true);
      assert.equal(mine.items[0].canDelete, true);
      const feed = await a.questions(id);
      assert.deepEqual(
        feed.items.map((x) => x.id),
        [theirs.id, question.id]
      );
      assert.equal(feed.items[0].local, false);
      assert.equal(feed.items[0].visited, false);
      assert.equal(feed.items[0].canDelete, false);
      assert.equal(feed.items[0].homeRegionId, undefined);
      const answer = await b.answerQuestion(
        question.id,
        '정류장에서 5분 걸어요.'
      );
      const read = async () => (await a.answers(question.id)).items[0];
      const item = await read();
      assert.equal(item.userId, other.user.id);
      assert.equal(item.author, other.user.nickname);
      assert.equal(item.local, true);
      assert.equal(item.visited, false);
      assert.equal(item.mine, false);
      assert.equal(item.canDelete, false);
      assert.deepEqual(item.region, region);
      assert.equal(item.user, undefined);
      assert.equal(item.homeRegionId, undefined);
      assert.equal(item.email, undefined);
      assert.equal((await a.myQuestions()).items[0].answerCount, 1);
      await assert.rejects(
        a.deleteCommunityPost('ANSWER', answer.id),
        notFound
      );
      await assert.rejects(
        b.deleteCommunityPost('QUESTION', question.id),
        notFound
      );

      const visit = await prisma.regionVisit.create({
        data: {
          regionId: id,
          userId: other.user.id,
          verifiedAt: new Date(Date.now() - 60000),
          expiresAt: new Date(Date.now() + 60000),
        },
      });
      assert.equal((await read()).visited, true);
      assert.equal((await a.questions(id)).items[0].visited, false);
      await b.setNeighborhood(null);
      assert.equal(await b.myNeighborhood(), null);
      assert.equal((await read()).local, false);
      assert.equal((await read()).visited, true);
      const recommendation = await b.createVisitorRecommendation({
        regionId: id,
        placeName: '바다 카페',
        category: 'CAFE',
        note: '바다가 보이는 조용한 카페예요.',
      });
      const reviews = (api) => api.listVisitorRecommendations(id, 'CAFE');
      assert.equal((await reviews(b)).items[0].mine, true);
      assert.equal((await reviews(a)).items[0].mine, false);
      assert.equal((await reviews(a)).items[0].userId, other.user.id);
      await prisma.regionVisit.update({
        where: { id: visit.id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      assert.equal((await read()).visited, false);

      await a.setBlocked(other.user.id, true);
      assert.equal((await reviews(a)).total, 0);
      assert.equal((await a.myQuestions()).items[0].answerCount, 0);
      assert.deepEqual((await a.answers(question.id)).items, []);
      assert.deepEqual(
        (await b.questions(id)).items.map((x) => x.id),
        [theirs.id]
      );
      assert.deepEqual(
        (await a.questions(id)).items.map((x) => x.id),
        [question.id]
      );
      await assert.rejects(b.answers(question.id), notFound);
      await assert.rejects(
        b.answerQuestion(question.id, '차단 후 답변'),
        notFound
      );
      await assert.rejects(a.answerQuestion(theirs.id, '반대 방향'), notFound);
      await a.setBlocked(other.user.id, false);
      assert.equal((await read()).id, answer.id);
      const newest = await b.answerQuestion(question.id, '새 답변입니다.');
      assert.equal((await read()).id, newest.id);
      await b.deleteCommunityPost('ANSWER', answer.id);
      assert.equal((await a.myQuestions()).items[0].answerCount, 1);
      await b.deleteVisitorRecommendation(recommendation.id);
      assert.equal((await reviews(a)).total, 0);
      await a.deleteCommunityPost('QUESTION', question.id);
      await assert.rejects(b.answers(question.id), notFound);
      await assert.rejects(
        b.answerQuestion(question.id, '삭제된 글'),
        notFound
      );
      assert.equal((await a.myQuestions()).items.length, 0);

      const admin = await account();
      await prisma.user.update({
        where: { id: admin.user.id },
        data: { role: 'ADMIN' },
      });
      assert.equal((await admin.api.questions(id)).items[0].canDelete, true);
      await admin.api.deleteCommunityPost('QUESTION', theirs.id);
      await prisma.communityQuestion.createMany({
        data: Array.from({ length: 21 }, (_, i) => ({
          userId: other.user.id,
          regionId: id,
          body: '페이지 확인 ' + i,
        })),
      });
      const first = await a.questions(id);
      const second = await a.questions(id, 2);
      assert.equal(first.items.length, 20);
      assert.equal(first.hasMore, true);
      assert.equal(second.items.length, 1);
      assert.equal(second.hasMore, false);
      assert.ok(first.items.at(-1).id > second.items[0].id);
      await prisma.user.update({
        where: { id: other.user.id },
        data: { deletedAt: new Date() },
      });
      assert.deepEqual((await a.questions(id)).items, []);
    } finally {
      await prisma.neighborhood.deleteMany({ where: { id } });
    }
  }));
