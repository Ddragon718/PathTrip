import { useRef, useState } from 'react';
import { ApiError, type createPathTripClient } from '@pathtrip/api-client';

type Mode = 'login' | 'signup' | 'id' | 'password' | 'reset';
type Client = ReturnType<typeof createPathTripClient>;
export const passwordHint = '8자 이상 · 특수문자 1개 이상 · 최대 72바이트';

const buttons = {
  login: '로그인하기',
  signup: '가입하고 시작하기',
  id: '아이디 안내 받기',
  password: '인증번호 받기',
  reset: '비밀번호 재설정',
};
const titles = {
  login: '로그인',
  signup: '회원가입',
  id: '아이디 찾기',
  password: '비밀번호 찾기',
  reset: '새 비밀번호 설정',
};
const help = {
  login: '저장해 둔 여행으로 돌아가세요.',
  signup: '다른 사람과 겹치지 않는 닉네임을 2~30자로 입력해 주세요.',
  id: '현재 닉네임을 입력하세요. 이메일 앞부분은 선택 사항이에요.',
  password: '가입한 이메일로 일회용 인증번호를 보내 드려요.',
  reset:
    '인증번호는 10분 동안 유효해요. 새 번호를 받으면 이전 번호는 만료돼요.',
};

export function useAuthForm(
  api: Client,
  onAuthenticated: () => void | Promise<void>
) {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [nickname, setNickname] = useState('');
  const [prefix, setPrefix] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const pending = useRef(false);
  const resend = useRef(new Map<string, number>());
  const account = mode === 'login' || mode === 'signup';
  function change(next: Mode) {
    setMode(next);
    setPassword('');
    setConfirm('');
    setCode('');
    setError('');
    setNotice('');
  }
  async function submit() {
    if (busy || pending.current) return;
    setError('');
    setNotice('');
    if (
      (mode !== 'id' && !email.trim()) ||
      ((account || mode === 'reset') && !password) ||
      ((mode === 'id' || mode === 'signup') && !nickname.trim())
    ) {
      setError('필수 항목을 모두 입력해 주세요.');
      return;
    }
    if (mode === 'reset' && password !== confirm) {
      setError('새 비밀번호가 일치하지 않아요.');
      return;
    }
    let registered = false;
    pending.current = true;
    setBusy(true);
    try {
      if (mode === 'id' || mode === 'password') {
        const target =
          mode === 'id'
            ? 'id:' + nickname.trim().toLowerCase() + ':' + prefix.trim()
            : 'password:' + email.trim().toLowerCase();
        const wait = (resend.current.get(target) ?? 0) - Date.now();
        if (wait > 0) {
          if (mode === 'password') change('reset');
          setNotice(
            '이미 요청했어요. 메일함을 확인하거나 ' +
              Math.ceil(wait / 1000) +
              '초 뒤 다시 요청해 주세요.'
          );
          return;
        }
        const result =
          mode === 'id'
            ? await api.findId({ nickname, emailPrefix: prefix.trim() })
            : await api.requestPasswordReset(email);
        resend.current.set(target, Date.now() + 60_000);
        if (mode === 'password') change('reset');
        const inbox =
          result.delivery === 'local'
            ? 'Mac의 테스트 메일함(temp/recovery-mail/latest.txt)'
            : '가입한 이메일의 받은편지함과 스팸함';
        setNotice(
          '정보가 일치하면 메일이 도착해요. ' + inbox + '을 확인해 주세요.'
        );
        return;
      }
      if (mode === 'reset') {
        await api.resetPassword({ email, code, password });
        change('login');
        setNotice('비밀번호가 변경됐어요. 새 비밀번호로 로그인해 주세요.');
        return;
      }
      if (mode === 'signup') {
        await api.signup({ email, password, nickname });
        registered = true;
      }
      await api.login({ email, password });
      await onAuthenticated();
    } catch (err) {
      if (registered) {
        change('login');
        setNotice(
          '회원가입을 마쳤어요. 자동 로그인에 실패했어요. 비밀번호를 입력해 다시 로그인해 주세요.'
        );
      } else if (
        err instanceof ApiError &&
        err.code === 'EMAIL_ALREADY_EXISTS'
      ) {
        change('login');
        setNotice(
          '이미 가입된 이메일이에요. 로그인하거나 아래에서 비밀번호를 찾아보세요.'
        );
      } else
        setError(
          err instanceof ApiError
            ? err.message
            : '연결하지 못했어요. 네트워크를 확인한 뒤 다시 시도해 주세요.'
        );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return {
    mode,
    account,
    change,
    email,
    setEmail,
    password,
    setPassword,
    nickname,
    setNickname,
    prefix,
    setPrefix,
    code,
    setCode,
    confirm,
    setConfirm,
    busy,
    submit,
    notice,
    error,
    title: titles[mode],
    help: help[mode],
    label: busy ? '처리 중…' : buttons[mode],
  };
}
