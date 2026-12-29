import { discoveryCategories, type Place } from '@pathtrip/api-client';
import { accessHint, pinLabel, pinWarning } from '../../../shared/mapPin';
import type { MapPinState } from '../../../shared/useMapPin';
import { TravelMap } from './TravelMap';

export function PinEditor({
  pin: p,
  places,
}: {
  pin: MapPinState;
  places: Place[];
}) {
  return (
    <>
      <div className="basket-content pin-editor" key={p.step}>
        {p.step === 'map' ? (
          <>
            <p>
              지도를 움직여 원하는 위치를 눌러 주세요. 다시 누르면 핀이
              이동해요.
            </p>
            <div className="pin-picker-map">
              <TravelMap
                fill
                provider="KAKAO"
                destination="DOMESTIC"
                points={places}
                onPick={p.choose}
                initialCamera={p.camera}
                initialPin={p.initial}
              />
            </div>
            <div className="pin-row">
              <small aria-live="polite">
                {p.point ? pinLabel(p.point) : '선택한 위치가 없어요'}
              </small>
              <button
                type="button"
                className="pin-link"
                onClick={p.enterCoords}
              >
                좌표 직접 입력
              </button>
            </div>
          </>
        ) : p.step === 'coords' ? (
          <>
            <label>
              위도, 경도
              <input
                maxLength={60}
                placeholder="예) 37.45631, 126.70521"
                value={p.manual}
                onChange={(e) => p.setManual(e.target.value)}
              />
            </label>
            <small>위도와 경도를 쉼표로 구분해 입력하세요.</small>
          </>
        ) : (
          <>
            <div className="pin-row">
              <small>핀 · {p.point && pinLabel(p.point)}</small>
              <button
                type="button"
                className="pin-link"
                onClick={p.enterMap}
                disabled={p.saving}
              >
                위치 변경
              </button>
            </div>
            <label>
              장소 이름
              <input
                required
                maxLength={150}
                placeholder="예) 방파제 끝 노을 스팟"
                value={p.name}
                disabled={p.saving}
                onChange={(e) => p.setName(e.target.value)}
              />
            </label>
            <div className="pin-categories" role="group" aria-label="장소 분류">
              {discoveryCategories.map((c) => (
                <button
                  key={c.value}
                  aria-pressed={p.category === c.value}
                  disabled={p.saving}
                  onClick={() => p.setCategory(c.value)}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <label>
              주소 (선택)
              <input
                maxLength={300}
                placeholder={
                  p.locating
                    ? '주소를 찾고 있어요…'
                    : '주소 없이도 핀을 저장할 수 있어요'
                }
                disabled={p.locating || p.saving}
                value={p.address}
                onChange={(e) => p.setAddress(e.target.value)}
              />
            </label>
            <small role="status">{p.status}</small>
            <label>
              찾아가는 방법과 주의사항 (선택)
              <textarea
                maxLength={1000}
                rows={4}
                placeholder={accessHint}
                disabled={p.saving}
                value={p.note}
                onChange={(e) => p.setNote(e.target.value)}
              />
            </label>
            <small>
              {p.note.length}/1000 · {pinWarning}
            </small>
          </>
        )}
      </div>
      <footer className="basket-footer">
        {p.error && <p role="alert">{p.error}</p>}
        <button
          className="button button-forest"
          onClick={p.step === 'details' ? p.save : p.confirm}
          disabled={p.disabled}
        >
          {p.action}
        </button>
      </footer>
    </>
  );
}
