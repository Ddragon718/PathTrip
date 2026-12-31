'use client';
import { pinDirections } from '../../../shared/mapPin';
import { useEffect, useRef } from 'react';
import { locationError, type Device } from '../../../shared/guidanceSession';
import { guideModes, guideNames, isTransit } from '../../../shared/navigation';
import {
  useGuideSetup,
  guidanceNotice,
  transitNotice,
  roadNotice,
  useGuidance,
  type GuidanceProps,
  type ActiveGuidanceProps,
} from '../../../shared/useGuidance';
import { attributionUrl, distance } from '../../../shared/routeDisplay';
import { TravelMap } from './TravelMap';

const device: Device = {
  async watch(onFix, fail) {
    if (!window.isSecureContext || !navigator.geolocation) {
      fail('위치 안내는 HTTPS 또는 이 기기의 localhost에서 이용할 수 있어요.');
      return () => {};
    }
    const id = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) =>
        onFix({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
          timestamp,
        }),
      () => fail(locationError),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  },
  speak(text) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ko-KR';
    window.speechSynthesis.speak(utterance);
  },
  quiet() {
    window.speechSynthesis?.cancel();
  },
};

export function Guidance(props: GuidanceProps) {
  const setup = useGuideSetup(props);
  const dialog = useRef<HTMLDialogElement>(null);
  const { onClose } = props;
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    const hide = () => {
      if (document.hidden && setup.started) onClose();
    };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [onClose, setup.started]);
  return (
    <dialog
      ref={dialog}
      className={setup.started ? 'guidance' : 'guide-setup'}
      aria-labelledby="guide-title"
      onCancel={onClose}
    >
      {setup.started ? (
        <ActiveGuide
          key={setup.mode}
          {...props}
          mode={setup.mode}
          walk={setup.walk}
          voice={setup.voice}
          setVoice={setup.setVoice}
          onNext={setup.next}
          choose={setup.choose}
        />
      ) : (
        <>
          <button
            className="guide-voice setup-close"
            aria-label="이동 수단 선택 닫기"
            onClick={onClose}
          >
            ✕
          </button>
          <small>현재 위치 → {setup.target.name}</small>
          <h2 id="guide-title">어떻게 이동할까요?</h2>
          {setup.target.isMapPin && (
            <p className="pin-note">핀 안내 · {pinDirections(setup.target)}</p>
          )}
          <fieldset className="guide-options" aria-label="이동 수단">
            {guideModes.map((mode) => (
              <label key={mode}>
                <input
                  type="radio"
                  name="guide-mode"
                  value={mode}
                  checked={mode === setup.mode}
                  onChange={() => setup.select(mode)}
                />
                {guideNames[mode]}
              </label>
            ))}
          </fieldset>
          <p>{isTransit(setup.mode) ? transitNotice : roadNotice}</p>
          <p>{guidanceNotice}</p>
          <button
            className="button button-primary button-full"
            onClick={setup.start}
          >
            길안내 시작
          </button>
        </>
      )}
    </dialog>
  );
}
function ActiveGuide(props: ActiveGuidanceProps) {
  const g = useGuidance(props, device);
  return (
    <>
      <div className="nav-map">
        <TravelMap
          provider="KAKAO"
          destination="DOMESTIC"
          points={g.points}
          paths={g.paths}
          position={g.position}
          fill
        />
        <a href={attributionUrl} target="_blank" rel="noreferrer">
          © OpenStreetMap 기여자
        </a>
      </div>
      <div className="guide-turn" role="status">
        {g.arrow && <span aria-hidden="true">{g.arrow}</span>}
        <div>
          <strong>{g.ahead}</strong>
          {g.instruction}
          {g.current && <small>현재 · {g.current}</small>}
        </div>
      </div>
      <div className="guide-info">
        <small>
          {guideNames[props.mode]} · {props.index + 1}/{props.places.length}번째
          장소
        </small>
        <h2 id="guide-title">{g.target.name}</h2>
        {g.progress && !g.progress.routeEnded && (
          <div className="route-metrics">
            <span>
              <b>{g.eta}</b>
              <small>
                {g.toRoadEnd
                  ? '경로 끝 예상'
                  : g.transit
                    ? '도보 도착'
                    : '도착 예정'}
              </small>
            </span>
            <span>
              <b>{g.time}</b>
              <small>{g.transit ? '도보 시간' : '예상 이동'}</small>
            </span>
            <span>
              <b>{g.remaining}</b>
              <small>{g.toRoadEnd ? '경로 끝까지' : '남은 거리'}</small>
            </span>
          </div>
        )}
        {g.stage && (
          <p>
            <b>{g.stage.text}</b> · {g.stage.detail}
          </p>
        )}
        {g.shortfall && <p>{g.shortfall}</p>}
        {g.failed && g.external && (
          <a target="_blank" rel="noreferrer" href={g.external}>
            카카오맵에 출발·도착지 보내기 ↗
          </a>
        )}
        <details>
          <summary>안내 상세 보기</summary>
          {g.target.isMapPin && (
            <p className="pin-note">핀 안내 · {pinDirections(g.target)}</p>
          )}
          <p>{isTransit(props.mode) ? transitNotice : roadNotice}</p>
          {g.rides?.map((r, i) => (
            <div key={i} className={r.active ? 'active-ride' : ''}>
              <small>
                {r.walk} · {r.direction}
              </small>
              <div>
                <strong>{r.line}</strong> · {r.stops}
              </div>
            </div>
          ))}
          {!!g.lastWalk && (
            <p>
              도보 {distance(g.lastWalk)} → {g.target.name}
            </p>
          )}
          {!g.failed && g.external && (
            <a target="_blank" rel="noreferrer" href={g.external}>
              카카오맵에 출발·도착지 보내기 ↗
            </a>
          )}
        </details>
      </div>
      <div className="guide-controls">
        {g.failed ? (
          <button className="button button-primary" onClick={g.retry}>
            다시 시도
          </button>
        ) : (
          <>
            {!!g.transit?.index && (
              <button className="guide-voice" onClick={() => g.moveStage(-1)}>
                이전 구간
              </button>
            )}
            {g.stage && (
              <button
                className="button button-primary"
                onClick={() => g.moveStage(1)}
              >
                {g.stage.action}
              </button>
            )}
            {(g.canWalk || g.checkPosition) && (
              <button
                className="button button-primary"
                onClick={g.canWalk ? props.walk : g.retry}
              >
                {g.canWalk ? '도보로 다시 찾기' : '위치 다시 확인'}
              </button>
            )}
            {g.finalStep && g.nextPlace && (
              <button className="button button-primary" onClick={props.onNext}>
                다음 장소 안내
              </button>
            )}
          </>
        )}
        {'speechSynthesis' in window && (
          <button
            className="guide-voice"
            aria-pressed={g.voice}
            onClick={g.toggleVoice}
          >
            {g.voice ? '음성 켬' : '음성 끔'}
          </button>
        )}
        <button className="guide-voice" onClick={props.choose}>
          수단 변경
        </button>
        <button className="guide-voice guide-end" onClick={props.onClose}>
          안내 종료
        </button>
      </div>
    </>
  );
}
