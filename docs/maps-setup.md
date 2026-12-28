# 카카오·Google 지도 연결

## 동작 규칙

현재 운영 범위는 국내 여행입니다. 웹과 iPhone은 새 여행을 국내로 만들고 카카오맵과 카카오 Local 검색을 사용합니다. 해외 여행은 기존에 저장된 장소를 볼 수 있습니다. 지도·검색과 지도 공급자 선택은 제공하지 않습니다. Google 설정은 해외 서비스 준비용으로만 남아 있습니다.

- 웹은 카카오맵 JavaScript SDK를 사용하고 iPhone은 같은 지도 화면을 WebView로 엽니다.
- iOS에서 카카오맵을 불러올 수 없으면 Apple 지도에 표시 가능한 좌표를 임시로 보여 줍니다. **카카오맵 재시도**로 다시 연결할 수 있습니다. 웹은 오류 안내와 다시 불러오기 버튼을 제공합니다.
- 장소·동선 데이터와 검색 공급자는 임시 지도 전환의 영향을 받지 않습니다. 자동차·도보·자전거는 [국내 도로 길찾기](road-routing.md)의 구간별 좌표로만 선을 그립니다. 추천 동선에서 다음 장소까지 길 보기를 열면 회전별 예상 시간·거리와 대표 좌표까지의 차이를 볼 수 있습니다. 대중교통과 미리보기에서는 선을 생략합니다.

## 1. 데이터베이스

PostgreSQL을 실행하고 루트 `.env`의 `DATABASE_URL`을 확인한 후 실행합니다.

```bash
npm run prisma:deploy
npm run build
```

`20261018000100_trip_map_preferences` migration이 두 설정 컬럼을 추가합니다.
운영 DB는 먼저 백업하고 migration을 적용한 뒤 새 API를 배포하세요.

## 2. 키 설정

예제 파일을 참고해 실제 환경 파일을 만드세요. 이미 있는 파일은 덮어쓰지 말고 필요한 항목만 추가합니다.
실제 키를 Git이나 채팅에 붙여 넣지 마세요.

`npm run maps:setup`으로 기존 값을 보존하며 입력 칸을 준비하고, `npm run maps:status`로 키 원문 없이 준비 상태를 확인할 수 있습니다. 상세 발급 순서는 [API 키 안내](api-keys-guide.md)를 따르세요.

무료 테스트 보호를 위해 서버의 `GOOGLE_MAPS_REQUESTS_ENABLED` / `KAKAO_MAPS_REQUESTS_ENABLED`와 웹의 `GOOGLE_MAPS_WEB_ENABLED` / `KAKAO_MAPS_WEB_ENABLED`는 기본 `false`입니다. 키 입력만으로 실행되지 않습니다. 공급자 무료 쿼터와 할당량 설정을 확인한 뒤 해당 공급자만 활성화합니다. [API 비용 보호](api-cost-protection.md)

| 환경 파일             | 변수                                  | 용도                                                    |
| --------------------- | ------------------------------------- | ------------------------------------------------------- |
| 루트 `.env`           | `KAKAO_MAP_REST_API_KEY`              | 서버의 카카오 장소 검색·주소 변환                       |
| 루트 `.env`           | `GOOGLE_PLACES_API_KEY`               | 서버의 Google Places API (New) 검색                     |
| 루트 `.env`           | `GOOGLE_GEOCODING_API_KEY`            | 지역 ID 조회 및 현재 위치의 방문 지역 인증              |
| `apps/web/.env.local` | `NEXT_PUBLIC_KAKAO_MAP_JS_KEY`        | 웹 및 iOS WebView의 카카오 지도                         |
| `apps/web/.env.local` | `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`     | 웹 Google Maps JavaScript API                           |
| `apps/web/.env.local` | `NEXT_PUBLIC_GOOGLE_MAP_ID`           | Google JavaScript 지도 ID. 미설정 시 개발용 DEMO_MAP_ID |
| `apps/mobile/.env`    | `EXPO_PUBLIC_GOOGLE_MAPS_IOS_API_KEY` | Google Maps SDK for iOS                                 |
| `apps/mobile/.env`    | `EXPO_PUBLIC_MAP_WEB_BASE_URL`        | 카카오 지도 화면을 제공하는 Next.js 주소                |

### 카카오

JavaScript 키에 `http://localhost:3000`과 운영 웹 도메인을 등록합니다. iPhone 실기기는 `EXPO_PUBLIC_MAP_WEB_BASE_URL`의 실제 출처(프로토콜, 호스트, 포트)도 같은 키의 JavaScript SDK 도메인에 추가합니다. 경로나 API 서버 주소는 입력하지 않습니다. 카카오 SDK가 도메인 불일치로 401을 반환하면 웹에서는 다시 불러오기를, iPhone에서는 저장한 좌표를 Apple 지도에 임시 표시하고 카카오맵 재시도를 제공합니다. 장소 검색과 저장은 계속 카카오 기준입니다.
실제 iPhone에서 Mac의 LAN 주소를 사용하면 그 주소도 등록해야 합니다.
REST API 키를 JavaScript 키 자리에 넣지 마세요.
콘솔에서 해당 앱의 지도 사용 설정도 확인하세요.
등록한 도메인에서만 웹 지도가 동작합니다. [공식 가이드](https://apis.map.kakao.com/web/guide/)

### Google (국내 테스트에서는 비활성 유지)

Maps JavaScript API, Maps SDK for iOS, Places API (New), Geocoding API를 필요한 프로젝트에서 활성화합니다.
Google Cloud의 결제·할당량 설정도 확인하세요. 키는 웹/서버/iOS용을 분리합니다.

- 웹 키: HTTP referrer를 개발·운영 웹 도메인으로 제한하고 Maps JavaScript API만 허용합니다.
- iOS 키: 앱 번들 ID `com.pathtrip.app`으로 제한하고 Maps SDK for iOS를 허용합니다.
- 서버 키: Places API (New)로 제한합니다. 고정 송신 IP가 있는 배포 환경이면 IP 제한도 설정합니다.
- 방문 인증 서버 키: 별도 키를 Geocoding API로 제한합니다.
- 공개 접두사(`NEXT_PUBLIC_`, `EXPO_PUBLIC_`) 키는 사용자에게 노출되는 키입니다. 서버 검색 키는 여기에 넣지 마세요.

Google iOS 설정은 `apps/mobile/app.config.ts`의 `react-native-maps` 플러그인으로 전달합니다.
키 변경 후 JS 새로고침만 하지 말고 네이티브 앱을 다시 빌드하세요.
[Expo iOS 지도 설정](https://docs.expo.dev/versions/latest/sdk/map-view/#ios),
[Google iOS 설정](https://developers.google.com/maps/documentation/ios-sdk/get-api-key),
[Places 검색 요청](https://developers.google.com/maps/documentation/places/web-service/text-search)

## 3. 실행과 iPhone 연결

API와 웹을 각각 실행합니다.

```bash
npm run dev
npm run dev:web
```

시뮬레이터의 기본 주소는 API `http://localhost:3113`, 지도 웹 `http://localhost:3000`입니다. 배포 앱에서는 두 주소 모두 HTTPS 운영 주소를 사용합니다.

### iPhone 지도용 로컬 주소

테스트 중에는 Mac 이름을 유지하고 Bonjour로 `pathtrip.local`을 알립니다. Mac과 iPhone을 같은 신뢰할 수 있는 로컬 네트워크에 연결합니다.

1. 웹 서버를 `127.0.0.1:3000`에서 실행합니다. `npm run dev:web`이 모든 인터페이스를 점유한다면 대신 저장소 루트에서 `npm run dev --workspace @pathtrip/web -- --hostname 127.0.0.1`을 사용합니다.
2. 카카오 JavaScript SDK 도메인에 기존 `http://localhost:3000`을 유지하고 `http://pathtrip.local:3000`을 추가합니다. 호스트 끝에 점을 붙이지 않습니다.
3. 별도 터미널에서 `npm run maps:iphone`을 실행합니다. 기본 인터페이스는 `en0`입니다. 다른 인터페이스를 쓸 때는 `npm run maps:iphone -- en1`처럼 지정합니다. 주소가 등록되면 iPhone Safari로 `http://pathtrip.local:3000`을 열어 지도를 확인합니다.
4. iPhone 테스트 빌드에 `EXPO_PUBLIC_MAP_WEB_BASE_URL=http://pathtrip.local:3000`을 전달하고 앱을 다시 빌드해 설치합니다. 이 주소는 국내 지도 화면과 지도 스크립트만 제공합니다. 로그인과 여행 저장에는 별도로 접근 가능한 기존 3113번 API 주소를 사용합니다.

이 Mac에서만 Xcode 실기기 실행 주소를 유지하려면 Git에서 제외된 `apps/mobile/ios/.xcode.env.local`의 기존 설정 아래에 다음을 추가합니다. 시뮬레이터, 아카이브, 직접 지정한 지도 빌드 설정은 유지합니다.

```sh
if [ "$PLATFORM_NAME" = "iphoneos" ] && [ "$ACTION" = "build" ] && [ -z "$EXPO_PUBLIC_MAP_WEB_BASE_URL" ]; then
  export EXPO_PUBLIC_MAP_WEB_BASE_URL="http://pathtrip.local:3000"
fi
```

네트워크나 Mac의 IP가 바뀌면 명령을 다시 실행합니다. 테스트를 마친 뒤 해당 터미널에서 `Ctrl+C`를 누르면 지도 공유와 Bonjour 등록이 함께 종료됩니다.

실기기에서 장소는 검색되지만 지도가 뜨지 않으면 다음을 확인합니다.

1. Mac과 iPhone이 같은 네트워크에 있는지 확인하고 iPhone Safari에서 지도 웹 주소의 `/maps/view?provider=KAKAO&destination=DOMESTIC`을 엽니다. 단독으로 열면 지도만 보입니다. 앱에서 장소 좌표를 보낼 때 번호가 표시됩니다.
2. 카카오 개발자 콘솔의 JavaScript SDK 도메인과 iPhone이 쓰는 지도 웹 주소를 비교합니다. Mac의 `localhost`와 실기기에서 접근하는 Mac의 네트워크 주소를 구분합니다.
3. 로컬 HTTP 개발 환경에서 iOS 네트워크 오류 `-1022`가 발생하면 최신 지도 웹 빌드를 실행 중인지 확인합니다. 로컬 지도 스크립트가 로드된 뒤 카카오 SDK를 호출하기 전에 `upgrade-insecure-requests`를 적용해 후속 스크립트·지도 타일은 HTTPS로 요청합니다. iOS 전체의 보안 정책을 해제할 필요가 없습니다.

EAS를 사용하면 빌드 환경에도 변수들을 등록하고 새 빌드를 생성하세요.

## 4. 출시 전 실제 연동 검증

자동 테스트는 외부 SDK·검색 응답을 모킹하므로 실제 키·네트워크·결제·도메인 설정을 검증하지 않습니다.

- [ ] 로그인 후 국내 여행을 다시 열었을 때 카카오맵과 저장된 장소 번호가 표시되는지 확인
- [ ] 두 장소를 담아 목록에서 확인하고 승인한 후에만 지도와 장소 목록이 함께 바뀌는지 확인
- [ ] 카카오맵 로딩 실패 시 Apple 지도 임시 표시, 복구 후 카카오맵 재시도 확인
- [ ] 기존 해외 여행은 저장 장소만 보이며 Google API를 호출하지 않는지 확인
- [ ] 실제 iPhone 카카오 WebView 접속, 확대·이동·마커·연결선 확인
- [ ] 검색 실패·네트워크 끊김·빈 결과·잘못된 키에서 오류 안내 확인
- [ ] 운영 도메인·키 제한·할당량과 지도/장소 데이터 사용 정책을 출시 전에 확인

키 미설정 시 연결 준비 안내가 표시되는 것은 의도된 동작이며 실제 지도 연동 성공을 뜻하지 않습니다.
