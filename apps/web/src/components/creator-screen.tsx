'use client';
import { useEffect } from 'react';
import type {
  CreatorProfile,
  CreatorPost,
  CreatorIdentity,
} from '@pathtrip/api-client';
import {
  useCreator,
  usePostEditor,
  type CreatorProps,
  type CreatorState,
} from '../../../shared/useCreator';
import {
  deleteQuestion,
  postNotice,
  pinNotice,
  visibility,
  type CreatorApi,
} from '../../../shared/creator';
import { avatarText } from '../../../shared/useMyPage';
import {
  BackIcon,
  EditIcon,
  PlusIcon,
  ProfileIcon,
  RouteIcon,
  SettingsIcon,
} from './Icons';
import { TravelNav } from './travel-nav';
import { MyPage } from './MyPage';
import s from './creator.module.css';

function Avatar({ person }: { person: CreatorIdentity }) {
  return (
    <span aria-hidden className={s.avatar}>
      {avatarText(person.nickname, person.avatar)}
    </span>
  );
}
function Channel({
  c,
  profile: p,
}: {
  c: CreatorState;
  profile: CreatorProfile;
}) {
  return (
    <section className={s.channel}>
      <div className={s.cover}>
        <div className={s.line}>
          <Avatar person={p} />
          <div>
            <small>{c.mine ? '나의 여행 채널' : '여행 채널'}</small>
            <h2>{p.nickname}</h2>
          </div>
        </div>
        {p.bio && <p>{p.bio}</p>}
        <div className={s.stats}>
          <span>
            <strong>{p.postCount}</strong>게시물
          </span>
          <button onClick={() => c.open({ feed: p.id, people: 'followers' })}>
            <strong>{p.followerCount}</strong>팔로워
          </button>
          <button onClick={() => c.open({ feed: p.id, people: 'following' })}>
            <strong>{p.followingCount}</strong>팔로잉
          </button>
        </div>
      </div>
      <div className={s.actions}>
        {c.mine ? (
          <>
            <button onClick={c.showBio}>소개 수정</button>
            <button className={s.primary} onClick={() => c.compose()}>
              <PlusIcon />
              동선 게시하기
            </button>
          </>
        ) : (
          <button
            className={s.primary}
            disabled={c.busy}
            onClick={() => {
              if (
                p.isFollowing ||
                window.confirm(visibility + ' 팔로우할까요?')
              )
                void c.follow();
            }}
          >
            {p.isFollowing ? '팔로우 취소' : '팔로우'}
          </button>
        )}
      </div>
    </section>
  );
}
function Stops({ region, stops }: { region: string; stops: string[] }) {
  return (
    <section className={s.stops}>
      <strong className={s.line}>
        <RouteIcon />
        {region} · {stops.length}곳
      </strong>
      <ol>
        {stops.map((name, i) => (
          <li key={i}>{name}</li>
        ))}
      </ol>
    </section>
  );
}
function Story({
  post,
  c,
  own,
}: {
  post: CreatorPost;
  c: CreatorState;
  own: boolean;
}) {
  return (
    <article className={s.card}>
      <div className={s.line}>
        <button
          className={s.author}
          onClick={() => c.showProfile(post.author.id)}
        >
          <Avatar person={post.author} />
          {post.author.nickname}
        </button>
        <time dateTime={post.createdAt}>
          {new Date(post.createdAt).toLocaleDateString('ko-KR')}
        </time>
      </div>
      <h2>{post.title}</h2>
      <p>{post.description}</p>
      <Stops region={post.region} stops={post.stops} />
      {own && (
        <div className={s.line}>
          <button disabled={c.busy} onClick={() => c.compose(post)}>
            수정
          </button>
          <button
            disabled={c.busy}
            onClick={() => {
              if (window.confirm(deleteQuestion)) void c.remove(post.id);
            }}
          >
            삭제
          </button>
        </div>
      )}
    </article>
  );
}
function Editor({
  api,
  c,
  post,
}: {
  api: CreatorApi;
  c: CreatorState;
  post: CreatorPost | undefined;
}) {
  const e = usePostEditor(api, post, c.write);
  return (
    <div className={s.card}>
      {!post && (
        <>
          {e.trips.length > 0 && (
            <label>
              내 여행 선택
              <select
                value={e.tripId ?? ''}
                onChange={(event) => e.choose(Number(event.target.value))}
              >
                {e.trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {e.loading ? (
            <p>동선을 불러오고 있어요.</p>
          ) : e.error ? (
            <>
              <p role="alert">{e.error}</p>
              <button onClick={e.retry}>다시 시도</button>
            </>
          ) : !e.sources.length ? (
            <p>{e.empty}</p>
          ) : (
            e.sources.length > 1 && (
              <label>
                방문 순서 선택
                <select
                  value={e.index}
                  onChange={(event) => e.setIndex(Number(event.target.value))}
                >
                  {e.sources.map((source, i) => (
                    <option key={i} value={i}>
                      {source.label}
                    </option>
                  ))}
                </select>
              </label>
            )
          )}
        </>
      )}
      <label>
        게시물 제목
        <input
          value={e.title}
          maxLength={80}
          placeholder="예) 인천 바다를 따라 걷는 오후"
          onChange={(event) => e.setTitle(event.target.value)}
        />
      </label>
      <label>
        동선 설명
        <textarea
          value={e.description}
          rows={5}
          maxLength={1500}
          placeholder="방문 순서를 정한 이유와 기억에 남은 순간을 적어 보세요."
          onChange={(event) => e.setDescription(event.target.value)}
        />
      </label>
      {e.pinNotes.length > 0 && (
        <section className={s.stops}>
          <strong>핀 설명 함께 올리기</strong>
          <p>
            <small>{pinNotice}</small>
          </p>
          {e.pinNotes.map((p) => (
            <label key={p.placeId} className={s.pinChoice}>
              <input
                type="checkbox"
                checked={e.selected.includes(p.placeId)}
                disabled={c.busy}
                onChange={() => e.togglePin(p.placeId)}
              />
              <span>
                {p.name}
                <small>{p.note}</small>
              </span>
            </label>
          ))}
          <small role={e.tooLong ? 'alert' : 'status'}>{e.lengthHint}</small>
        </section>
      )}
      <small>
        {postNotice} {visibility}
      </small>
      {e.region && <Stops stops={e.stops} region={e.region} />}
      {c.error && (
        <>
          <p role="alert">{c.error}</p>
          {!post && <button onClick={e.retry}>동선 다시 확인</button>}
        </>
      )}
      <button
        className={s.primary}
        onClick={e.save}
        disabled={!e.ready || c.busy}
      >
        {post ? '수정 저장' : '회원에게 게시하기'}
      </button>
    </div>
  );
}
function Settings({ c }: { c: CreatorState }) {
  return (
    <section className={s.settings}>
      <button aria-label="마이페이지" onClick={c.openAccount}>
        <ProfileIcon />
        <span>
          마이페이지<small>프로필 · 비밀번호 · 활동 기록</small>
        </span>
        <BackIcon />
      </button>
      {c.profile && (
        <button aria-label="채널 소개 수정" onClick={c.showBio}>
          <EditIcon />
          <span>
            채널 소개 수정<small>회원에게 보여 줄 한 줄 소개</small>
          </span>
          <BackIcon />
        </button>
      )}
    </section>
  );
}

export function CreatorScreen(props: CreatorProps) {
  const c = useCreator(props);
  useEffect(() => {
    if (!c.resumeOnReconnect) return;
    window.addEventListener('online', c.reload);
    return () => window.removeEventListener('online', c.reload);
  }, [c.resumeOnReconnect, c.reload]);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [c.panel, c.editor, c.page, c.settings]);
  if (c.settings === 'account')
    return <MyPage {...props.account} onBack={c.back} />;
  return (
    <>
      <main className={s.page}>
        <div className={s.shell}>
          <header className={s.header}>
            <button onClick={c.back} disabled={c.busy}>
              <BackIcon />
              {c.root ? '내 여행' : '뒤로'}
            </button>
            <h1>{c.heading}</h1>
            {c.canOpenSettings ? (
              <button
                className={s.gear}
                onClick={c.openSettings}
                disabled={c.busy}
                aria-label="설정"
              >
                <SettingsIcon />
              </button>
            ) : !c.editor && !c.settings ? (
              <button onClick={c.reload} disabled={c.busy}>
                새로고침
              </button>
            ) : (
              <span />
            )}
          </header>
          {props.account.isDemo && !c.settings && (
            <small>
              미리보기 · 게시물과 팔로우는 다른 회원에게 보이지 않아요.
            </small>
          )}
          {c.showTabs && (
            <nav aria-label="여행 채널 메뉴" className={s.tabs}>
              {c.tabs.map((t) => (
                <button
                  key={t.feed}
                  aria-pressed={c.panel.feed === t.feed}
                  onClick={() => c.open({ feed: t.feed }, true)}
                >
                  {t.label}
                </button>
              ))}
            </nav>
          )}
          {c.editor?.kind === 'post' ? (
            <Editor api={props.api} c={c} post={c.editor.post} />
          ) : c.editor?.kind === 'bio' ? (
            <div className={s.card}>
              <label>
                한 줄 소개
                <input
                  value={c.bio}
                  maxLength={120}
                  onChange={(e) => c.setBio(e.target.value)}
                  placeholder="어떤 여행을 좋아하세요?"
                />
              </label>
              <small>{visibility}</small>
              {c.error && <p role="alert">{c.error}</p>}
              <button
                className={s.primary}
                disabled={c.busy}
                onClick={c.saveBio}
              >
                소개 저장
              </button>
            </div>
          ) : c.settings ? (
            <Settings c={c} />
          ) : c.loading ? (
            <p role="status">불러오는 중…</p>
          ) : (
            <>
              {c.error && (
                <p role="alert">
                  {c.error} <button onClick={c.reload}>다시 불러오기</button>
                </p>
              )}
              {c.profile && !c.panel.people && (
                <Channel profile={c.profile} c={c} />
              )}
              {c.panel.people ? (
                c.users.map((person) => (
                  <button
                    key={person.id}
                    className={s.person}
                    onClick={() => c.showProfile(person.id)}
                  >
                    <Avatar person={person} />
                    {person.nickname}
                  </button>
                ))
              ) : (
                <>
                  {(!c.error || c.posts.length > 0) && <h2>{c.feedTitle}</h2>}
                  {c.posts.map((p) => (
                    <Story
                      key={p.id}
                      post={p}
                      c={c}
                      own={p.author.id === props.account.user.id}
                    />
                  ))}
                </>
              )}
              {!c.error && !c.posts.length && !c.users.length && (
                <p className={s.card}>{c.empty}</p>
              )}
              {c.pages > 1 && (
                <div className={s.line}>
                  <button
                    disabled={c.page === 1}
                    onClick={() => c.changePage(c.page - 1)}
                  >
                    이전
                  </button>
                  {c.page} / {c.pages}
                  <button
                    disabled={c.page === c.pages}
                    onClick={() => c.changePage(c.page + 1)}
                  >
                    다음
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>
      {c.root && (
        <TravelNav
          current="creator"
          busy={c.busy}
          onHome={props.onBack}
          onCreate={props.onCreateTrip}
          onCreator={() => c.open({ feed: props.account.user.id }, true)}
        />
      )}
    </>
  );
}
