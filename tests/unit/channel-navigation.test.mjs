import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

// Exercise the client navigation without fetching channel or account data.
function mount(hook, props) {
  const state = [];
  let index;
  const react = {
    useState(initial) {
      const i = index++;
      if (!(i in state)) state[i] = initial;
      return [
        state[i],
        (next) => {
          state[i] = typeof next === 'function' ? next(state[i]) : next;
        },
      ];
    },
    useRef(initial) {
      return react.useState({ current: initial })[0];
    },
    useEffect() {},
  };
  const context = {
    exports: {},
    require: (id) => (id === 'react' ? react : {}),
  };
  const { outputText } = ts.transpileModule(
    readFileSync('apps/shared/' + hook + '.ts', 'utf8'),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }
  );
  vm.runInNewContext(outputText, context);
  return () => {
    index = 0;
    return context.exports[hook]({ api: {}, ...props });
  };
}
const account = { user: { id: 5, nickname: '길벗' }, isDemo: false };

test('홈의 동선 둘러보기는 둘러보기로 바로 열고 뒤로 가면 홈으로 돌아간다', (t) => {
  const home = t.mock.fn();
  const channel = mount('useCreator', { account, explore: true, onBack: home });
  assert.equal(channel().panel.feed, 'all');
  assert.equal(channel().canOpenSettings, false);
  channel().back();
  assert.equal(home.mock.callCount(), 1);
  assert.equal(mount('useCreator', { account })().panel.feed, account.user.id);
});

test('내 채널의 설정을 거쳐서만 마이페이지에 들어가고 한 단계씩 돌아간다', (t) => {
  const home = t.mock.fn();
  const channel = mount('useCreator', { account, onBack: home });
  channel().openAccount();
  assert.equal(channel().settings, null);
  assert.equal(channel().canOpenSettings, true);
  channel().openSettings();
  assert.equal(channel().heading, '설정');
  assert.equal(channel().root, false);
  assert.equal(channel().showTabs, false);
  channel().showBio();
  assert.equal(channel().heading, '소개 수정');
  channel().back();
  assert.equal(channel().settings, 'menu');
  channel().openAccount();
  assert.equal(channel().settings, 'account');
  const profile = mount('useMyPage', { ...account, onBack: channel().back });
  profile().edit('profile');
  profile().back();
  assert.equal(profile().panel, null);
  profile().toggleTrash();
  profile().back();
  assert.equal(profile().trash, false);
  assert.equal(channel().settings, 'account');
  profile().back();
  assert.equal(channel().settings, 'menu');
  channel().back();
  assert.equal(channel().root, true);
  assert.equal(home.mock.callCount(), 0);
  channel().back();
  assert.equal(home.mock.callCount(), 1);
});

test('다른 채널과 피드, 팔로워 목록, 게시물 작성 중에는 계정 설정을 열 수 없다', () => {
  const channel = mount('useCreator', { account });
  for (const next of [
    { feed: 8 },
    { feed: 'all' },
    { feed: 'following' },
    { feed: 5, people: 'followers' },
  ]) {
    channel().open(next);
    assert.equal(channel().canOpenSettings, false);
    channel().openSettings();
    assert.equal(channel().settings, null);
    channel().back();
    assert.equal(channel().canOpenSettings, true);
  }
  channel().compose();
  assert.equal(channel().canOpenSettings, false);
  channel().openSettings();
  assert.equal(channel().settings, null);
});

test('프로필을 받지 못해도 내 채널 제목이 팔로잉으로 바뀌지 않는다', () => {
  const channel = mount('useCreator', { account });
  assert.equal(channel().profile, null);
  assert.equal(channel().feedTitle, '동선 게시물');
  channel().open({ feed: 'all' }, true);
  assert.equal(channel().feedTitle, '새로 올라온 동선');
  channel().open({ feed: 'following' }, true);
  assert.equal(channel().feedTitle, '팔로우한 여행자의 동선');
  channel().open({ feed: 3 });
  assert.equal(channel().feedTitle, '동선 게시물');
});

test('여행자 동선의 작성자로 이동하면 해당 채널을 열고 뒤로 가면 동선으로 돌아간다', (t) => {
  const back = t.mock.fn();
  const channel = mount('useCreator', {
    account,
    initialAuthor: 12,
    onBack: back,
  });
  assert.equal(channel().panel.feed, 12);
  assert.equal(channel().canOpenSettings, false);
  channel().back();
  assert.equal(back.mock.callCount(), 1);
});
