import { useRef } from 'react';
import { readProfilePhoto } from '../lib/profile-photo';
import {
  avatarText,
  choices,
  historyTabs,
  historyWarning,
  trashHint,
  historyText,
  iconLabel,
  useMyPage,
  type MyPageProps,
} from '../../../shared/useMyPage';
import { passwordHint } from '../../../shared/useAuthForm';
import { BackIcon, LogOutIcon } from './Icons';

export function MyPage(props: MyPageProps) {
  const { user, isDemo } = props;
  const m = useMyPage(props);
  const file = useRef<HTMLInputElement>(null);
  const editing = m.panel === 'profile';
  return (
    <main className="app-background">
      <div className="page-shell account-page">
        <button className="back-link" onClick={m.back} disabled={m.busy}>
          <BackIcon /> {m.panel || m.trash ? '뒤로' : '설정으로 돌아가기'}
        </button>
        <h1>마이페이지</h1>
        <div className="account-grid">
          <section className="account-card">
            <div className="profile-id">
              <b>
                {m.photo ? (
                  <img alt="프로필 사진" width={64} height={64} src={m.photo} />
                ) : (
                  avatarText(
                    editing ? m.nickname : user.nickname,
                    editing ? m.avatar : user.avatar
                  )
                )}
              </b>
              <div>
                <h2>{user.nickname}</h2>
                <p>{isDemo ? '미리보기' : user.email}</p>
              </div>
            </div>
            {isDemo ? (
              <p>
                로그인하면 프로필과 비밀번호를 바꾸고 활동 기록을 볼 수 있어요.
              </p>
            ) : m.panel ? (
              <form
                className="form-stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  void m.save();
                }}
              >
                {editing ? (
                  <>
                    <input
                      ref={file}
                      type="file"
                      accept="image/*"
                      aria-label="프로필 사진 선택"
                      hidden
                      onChange={(e) => {
                        const chosen = e.currentTarget.files?.[0];
                        e.currentTarget.value = '';
                        if (chosen)
                          void m.pickPhoto(() => readProfilePhoto(chosen));
                      }}
                    />
                    <div className="account-actions">
                      <button
                        type="button"
                        disabled={m.busy}
                        onClick={() => file.current?.click()}
                      >
                        {m.picking ? '사진 준비 중…' : '사진 선택'}
                      </button>
                      {m.photo && (
                        <button
                          type="button"
                          disabled={m.busy}
                          onClick={() => m.chooseIcon(null)}
                        >
                          사진 제거
                        </button>
                      )}
                    </div>
                    <fieldset className="avatar-select" disabled={m.busy}>
                      <legend>프로필 아이콘</legend>
                      {choices.map((key) => (
                        <button
                          key={key ?? 'default'}
                          type="button"
                          aria-label={key ? iconLabel[key] : '이름 첫 글자'}
                          aria-pressed={!m.photo && m.avatar === key}
                          onClick={() => m.chooseIcon(key)}
                        >
                          {avatarText(m.nickname, key)}
                        </button>
                      ))}
                    </fieldset>
                    <label className="field">
                      <span>닉네임</span>
                      <input
                        required
                        minLength={2}
                        placeholder="중복 없이 2~30자 입력"
                        disabled={m.busy}
                        maxLength={30}
                        value={m.nickname}
                        onChange={(e) => m.setNickname(e.target.value)}
                      />
                    </label>
                  </>
                ) : (
                  <>
                    <label className="field">
                      <span>현재 비밀번호</span>
                      <input
                        type="password"
                        autoComplete="current-password"
                        value={m.current}
                        onChange={(e) => m.setCurrent(e.target.value)}
                        required
                      />
                    </label>
                    <label className="field">
                      <span>새 비밀번호</span>
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={m.password}
                        onChange={(e) => m.setPassword(e.target.value)}
                        required
                      />
                      <small>{passwordHint}</small>
                    </label>
                    <label className="field">
                      <span>새 비밀번호 확인</span>
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={m.confirm}
                        onChange={(e) => m.setConfirm(e.target.value)}
                        required
                      />
                    </label>
                    <p>변경하면 모든 기기에서 다시 로그인해야 해요.</p>
                  </>
                )}
                {m.error && (
                  <div className="form-error" role="alert">
                    {m.error}
                  </div>
                )}
                <div className="account-actions">
                  <button
                    disabled={m.busy}
                    type="button"
                    onClick={() => m.edit(null)}
                  >
                    취소
                  </button>
                  <button disabled={m.busy} className="confirm">
                    {m.picking
                      ? '사진 준비 중…'
                      : m.busy
                        ? '저장 중…'
                        : editing
                          ? '프로필 저장'
                          : '비밀번호 변경'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="account-actions">
                <button onClick={() => m.edit('profile')}>프로필 수정</button>
                <button onClick={() => m.edit('security')}>
                  비밀번호 변경
                </button>
              </div>
            )}
            {m.feedback && (
              <div role="status" className="account-notice">
                {m.feedback}
              </div>
            )}
            <button
              className="back-link"
              disabled={m.busy}
              onClick={props.onLogout}
            >
              <LogOutIcon />
              {isDemo ? '미리보기 종료' : '로그아웃'}
            </button>
          </section>
          {!isDemo && (
            <section className="account-card">
              <div className="history-heading">
                <h2>{m.trash ? '휴지통' : '활동 기록'}</h2>
                <button type="button" disabled={m.busy} onClick={m.toggleTrash}>
                  {m.trash ? '← 활동 기록' : '휴지통'}
                </button>
              </div>
              <div className="segmented-control">
                {(['travel', 'account'] as const).map((key) => (
                  <button
                    key={key}
                    disabled={m.busy}
                    onClick={() => m.select(key)}
                    className={key === m.kind ? 'active' : ''}
                    aria-pressed={key === m.kind}
                  >
                    {historyTabs[key]}
                  </button>
                ))}
              </div>
              {m.trash ? (
                <p>{trashHint}</p>
              ) : (
                m.kind === 'account' && (
                  <p>기록 기능을 시작한 이후의 로그인과 변경 내역이에요.</p>
                )
              )}
              {m.historyNote && <p role="status">{m.historyNote}</p>}
              {m.rows.map((item) => {
                const r = historyText(item);
                return (
                  <div key={r.key} className="history-row">
                    <div>
                      {m.kind === 'travel' && (
                        <p>
                          {r.label}
                          {r.trip ? ' · ' + r.trip : ''}
                        </p>
                      )}
                      <strong>{r.title}</strong>
                      <time dateTime={item.createdAt}>{r.date}</time>
                      {r.deadline && (
                        <time className="deadline" dateTime={item.purgeAt}>
                          {r.deadline}
                        </time>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={m.busy || m.loading}
                      className={m.trash ? 'restore' : 'remove'}
                      aria-label={
                        r.title +
                        ' ' +
                        r.date +
                        (m.trash ? ' 복원' : ' 기록 삭제')
                      }
                      onClick={() => {
                        if (
                          m.trash ||
                          window.confirm(r.title + '\n\n' + historyWarning)
                        )
                          void m.move(item);
                      }}
                    >
                      {m.trash ? '복원' : '삭제'}
                    </button>
                  </div>
                );
              })}
              {m.loading ? (
                <p role="status">기록을 불러오고 있어요…</p>
              ) : m.historyError ? (
                <div role="alert" className="form-error">
                  {m.historyError}
                </div>
              ) : !m.rows.length ? (
                <p>
                  {m.trash
                    ? '이 분류의 휴지통이 비어 있어요.'
                    : '아직 기록이 없어요.'}
                </p>
              ) : null}
              {!m.loading && (m.historyError || m.more) && (
                <button
                  className="back-link"
                  disabled={m.busy}
                  onClick={m.historyError ? m.retry : m.next}
                >
                  {m.historyError ? '다시 시도' : '이전 기록 더 보기'}
                </button>
              )}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
