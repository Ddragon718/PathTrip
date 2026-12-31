import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { ApiError } from '../../packages/api-client/dist/index.js';

const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../../apps/shared/useAuthForm.ts', import.meta.url),
    'utf8'
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }
);

// Re-render the common form with the state written by its event handlers.
function renderForm(api) {
  const state = [];
  let cursor = 0;
  const useState = (initial) => {
    const i = cursor++;
    if (!(i in state)) state[i] = initial;
    return [
      state[i],
      (value) => {
        state[i] = value;
      },
    ];
  };
  const context = {
    exports: {},
    require: (name) =>
      name === 'react'
        ? { useState, useRef: (current) => useState({ current })[0] }
        : { ApiError },
  };
  vm.runInNewContext(outputText, context);
  return () => {
    cursor = 0;
    return context.exports.useAuthForm(api, () =>
      assert.fail('unexpected login')
    );
  };
}

test('중복 가입은 이메일만 유지해 로그인으로 돌아가고 비밀번호 찾기를 이어갈 수 있다', async () => {
  const email = 'member@example.test';
  const form = renderForm({
    signup: async () => {
      throw new ApiError('duplicate', 409, 'EMAIL_ALREADY_EXISTS');
    },
    requestPasswordReset: async (target) => {
      assert.equal(target, email);
      return { delivery: 'local' };
    },
    resetPassword: async (input) => {
      assert.equal(input.code, '01234567');
      return { changed: true };
    },
  });
  form().change('signup');
  form().setEmail(email);
  form().setNickname('계정');
  form().setPassword('old-password');
  await form().submit();
  assert.equal(form().mode, 'login');
  assert.equal(form().password, '');
  assert.match(form().notice, /이미 가입/);
  form().change('password');
  await form().submit();
  assert.equal(form().mode, 'reset');
  assert.match(form().notice, /테스트 메일함/);
  form().setCode('01234567');
  form().setPassword('new-password');
  await form().submit();
  assert.match(form().error, /일치/);
  form().setConfirm('new-password');
  await form().submit();
  assert.equal(form().mode, 'login');
  assert.equal(form().code + form().password + form().confirm, '');
  assert.equal(form().email, email);
});

test('아이디 찾기는 입력한 닉네임과 앞부분만 보내고 등록된 이메일을 화면에 표시하지 않는다', async () => {
  const form = renderForm({
    findId: async (input) => {
      assert.equal(input.nickname, '여행자');
      assert.equal(input.emailPrefix, 'abc');
      return { delivery: 'email' };
    },
  });
  form().change('id');
  form().setNickname('여행자');
  form().setPrefix('abc ');
  await form().submit();
  assert.match(form().notice, /받은편지함/);
  assert.equal(form().email, '');
});

test('가입 후 자동 로그인 실패는 재가입 대신 로그인으로 안내하고 연타를 막는다', async () => {
  let count = 0;
  const form = renderForm({
    signup: async () => {
      count++;
    },
    login: async () => {
      throw new Error('offline');
    },
  });
  form().change('signup');
  form().setEmail('member@example.test');
  form().setNickname('계정');
  form().setPassword('this-is-a-test!');
  const { submit } = form();
  await Promise.all([submit(), submit()]);
  assert.equal(count, 1);
  assert.equal(form().mode, 'login');
  assert.equal(form().password, '');
  assert.equal(form().email, 'member@example.test');
  assert.match(form().notice, /회원가입을 마쳤/);
});

test('같은 이메일의 1분 이내 재요청은 기존 번호 입력으로 이어진다', async () => {
  let count = 0;
  const form = renderForm({
    requestPasswordReset: async () => {
      count++;
      return { delivery: 'email' };
    },
  });
  form().change('password');
  form().setEmail('member@example.test');
  await form().submit();
  form().change('password');
  await form().submit();
  assert.equal(form().mode, 'reset');
  assert.equal(count, 1);
  assert.match(form().notice, /초 뒤/);
  form().change('password');
  form().setEmail('second@example.test');
  await form().submit();
  assert.equal(count, 2);
});
