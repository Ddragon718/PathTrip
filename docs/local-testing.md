# 로컬 로그인과 iPhone 실기기 테스트

## 계정 준비

1. `.env.sample`을 참고해 루트 `.env`의 로컬 `DATABASE_URL`과 `ACCESS_SECRET`을 설정합니다.
2. `LOCAL_TEST_USER_PASSWORD`, `LOCAL_TEST_ADMIN_PASSWORD`에 서로 다른 12~72바이트 비밀번호를 설정합니다.
3. DB를 실행한 뒤 `npm run prisma:deploy`, `npm run seed:test-users`를 실행합니다.
4. `npm run dev`로 API를 실행하고 앱에서 미리보기 대신 로그인합니다.

| 이메일 | 역할 |
| --- | --- |
| `test@pathtrip.local` | USER |
| `admin@pathtrip.local` | ADMIN |

비밀번호는 `.env`에만 보관합니다. 스크립트는 localhost의 `pathtrip` DB에서만
동작하고 운영 모드를 거부합니다. 재실행 시 기존 계정의 비밀번호나 역할을
덮어쓰지 않으며, 설정과 기존 계정이 다르면 중단합니다.

일반 회원가입은 USER로 생성되며 `role` 입력은 거부됩니다. 로그인과 내 정보
응답에 역할이 포함됩니다. ADMIN 전용 화면·API는 아직 없고, ADMIN도 다른
사용자의 여행에 접근할 수 없습니다. 클라이언트의 역할 표시는 권한 검증을
대신하지 않습니다.

## 계정 찾기 메일

기본값은 `RECOVERY_DELIVERY=disabled`입니다. 로컬 DB에서 `npm run prisma:deploy` 후 `NODE_ENV=development RECOVERY_DELIVERY=local npm run dev`로 실행합니다. 이 모드는 로컬 PostgreSQL에서만 사용할 수 있습니다. 메일은 외부로 발송하지 않고 Mac의 `temp/recovery-mail/latest.txt`에 마지막 한 건만 저장합니다. 이 파일은 Git과 HTTP 공개 경로에 포함하지 않으며 테스트 후 지웁니다. 인증번호와 메일 내용은 공유하지 마세요.

웹과 앱의 로그인·회원가입 화면에 아이디 찾기와 비밀번호 찾기가 있습니다. 이미 등록한 이메일로 가입을 시도하면 이메일은 유지하고 비밀번호 칸을 비운 뒤 로그인 화면으로 돌아갑니다.

1. 아이디 찾기에서 테스트 닉네임 `테스트 여행자`를 입력하고 테스트 메일함에서 이메일을 확인합니다. 닉네임이 겹치면 이메일 앞부분도 입력합니다.
2. 비밀번호 찾기에서 가입 이메일을 입력한 뒤 새 메일의 수신 주소와 시각을 확인합니다. 8자리 번호와 새 비밀번호를 입력하고 다시 로그인합니다. 테스트 계정의 비밀번호를 바꾸면 기존 로컬 시드 비밀번호는 더 이상 일치하지 않습니다. 반복 테스트는 별도 계정을 권장합니다.
3. 운영에서는 `RECOVERY_DELIVERY=smtp`와 `SMTP_HOST`, `SMTP_PORT`(기본 465), `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`을 서버에만 설정합니다. 고유한 `ACCESS_SECRET`과 TLS를 사용합니다. 출시 전 실제 수신·스팸 분류·전송 실패를 점검합니다. 요청 접수가 수신을 보장하지 않습니다.

[OWASP 계정 복구 지침](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)을 참고해 오류 횟수, 만료, 재사용 차단과 세션 무효화를 검증합니다.
로컬 개발 DB에서 마이그레이션과 `npm test`를 실행한 뒤 `node --test tests/integration/account-recovery.test.mjs`로 확인할 수 있습니다. 매번 임시 계정을 생성해 검증 후 정리하며 외부 메일은 보내지 않습니다.

## 연결 및 확인

마이페이지 API는 `node --test tests/integration/my-page.test.mjs`로 로컬 개발 DB에서 확인합니다. 임시 회원 두 명으로 프로필과 비밀번호를 변경하고, 계정별 기록 분리·페이지 이동·삭제 장소 제외·이전 세션 만료를 검증합니다.

웹과 iPhone 홈 상단의 **마이페이지**를 누릅니다. 프로필 수정에서 닉네임과 여행 아이콘을 저장합니다. 첫 글자를 선택하면 기본 아이콘으로 돌아갑니다. 다른 기기에서 같은 계정으로 다시 로그인해 변경된 프로필을 확인합니다.
**여행·장소**에는 기존 여행과 저장 장소·동선이 표시됩니다. **계정 활동**에는 기록 기능 도입 이후의 로그인·변경 시각이 표시됩니다. 이전 기록은 20건씩 더 볼 수 있습니다. 비밀번호 변경은 현재 비밀번호와 새 비밀번호 확인을 요구하고 성공 후 다시 로그인합니다. 미리보기에서는 계정 데이터에 접근하지 않습니다.

- API 기본 주소: `http://localhost:3113`, 기본 바인딩: `127.0.0.1`.
- `GET /health`는 서버 생존 확인이며 DB 연결 검증은 아닙니다.
- 로그인 후 내 정보·여행 목록 조회로 DB까지 확인합니다. 토큰은 로그에 남기지 않습니다.
- iOS 시뮬레이터는 Mac의 localhost를 사용할 수 있습니다.
- 실제 iPhone은 접근 가능한 HTTPS API 또는 별도로 허용한 LAN 주소가 필요합니다.
- 샘플 미리보기 데이터는 저장되지 않습니다. 로그인 후 만드는 여행은 DB에 저장됩니다.

## 검증 명령

```bash
npm test
npm run build
npm run build --workspace @pathtrip/api-client
```

계정·비밀번호·토큰·DB 데이터·로그는 커밋하지 않습니다. DB 마이그레이션과
생성 스크립트, 관련 검증 코드는 함께 커밋합니다.

## 국내 서비스 출시 전 iPhone 검증 계획

### 1. 무료 개인 팀으로 설치

1. 신뢰하는 네트워크에 Mac과 iPhone을 연결합니다. 로컬 HTTP 테스트에는 전용 테스트 계정과 테스트 데이터만 사용합니다. API와 [지도 웹 화면](maps-setup.md)을 실행하고, 필요한 포트만 해당 기기에서 접근할 수 있게 합니다. DB는 Mac 안에서만 접근하도록 유지합니다.
2. 빌드 전에 `EXPO_PUBLIC_API_BASE_URL`과 `EXPO_PUBLIC_MAP_WEB_BASE_URL`에 iPhone에서 접속 가능한 주소를 지정합니다. 예를 들어 `http://my-mac.local:3113`과 `http://my-mac.local:3000`입니다. 카카오 JavaScript 키의 허용 도메인에 실제 지도 웹 주소를 등록합니다. Google 요청과 추가 유료 사용은 끈 상태로 유지합니다.
3. Xcode에서 `apps/mobile/ios/PathTrip.xcworkspace`를 열고 PathTrip 타깃의 자동 서명과 본인의 Personal Team을 선택합니다. USB로 연결한 iPhone의 페어링과 개발자 모드를 확인합니다. 기기와 팀 정보는 커밋하지 않습니다.
4. 실제 iPhone을 실행 대상으로 선택해 Release 구성으로 빌드하고 설치합니다. 처음 실행할 때 개발자를 신뢰하라는 안내가 나오면 설정 → 일반 → VPN 및 기기 관리에서 본인 계정과 앱 이름을 확인합니다. [Apple 개인 팀 프로파일](https://developer.apple.com/kr/help/account/basics/about-your-developer-account/)은 발급 후 7일이 지나면 다시 빌드하고 설치해야 합니다.
5. Mac 서버에 연결할 때 iOS의 [로컬 네트워크 권한](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy)을 허용합니다. 연결 실패 시 iPhone의 Safari에서 API 주소 뒤에 `/health`를 붙여 확인하고, 앱 권한과 지도 웹 주소를 각각 확인합니다. 테스트가 끝나면 임시 LAN 접근을 종료합니다.

Mac의 `localhost`에서만 지도가 보이고 카카오 SDK가 실기기 주소에 `401 domain mismatched`를 반환하면 [앱 → 플랫폼 키 → JavaScript 키 → JavaScript SDK 도메인](https://developers.kakao.com/docs/ko/app-setting/app)에서 실기기용 웹 주소를 확인합니다. API 주소와는 포트가 다릅니다. 기존 주소를 유지하고 테스트용 주소만 추가한 뒤 지도를 다시 엽니다.

### 2. 결제 전에 확인할 항목

실기기에서 확인한 결과만 기록합니다. 실패하면 앱 버전, iOS 버전, 재현 순서, 기대한 결과와 실제 동작을 남기고 같은 조건에서 수정 후 재검증합니다. 위치 좌표, 계정 정보, 기기 식별자는 기록하지 않습니다.

- [ ] **설치와 로그인** — 첫 실행, 잘못된 비밀번호, 정상 로그인, 종료 후 재실행, 로그아웃과 다른 계정의 여행 접근 차단을 확인합니다.
- [ ] **국내 여행** — 여행을 만들고 관광·맛집·카페·사진·숙소·기타 추천과 검색을 확인합니다. 장소 두 곳을 담고 카카오 지도 이동·확대, 마커, 방문 순서, 웹과 앱의 저장 결과를 비교합니다.
- [ ] **방문자 추천** — 현재 시·군·구와 화면의 인증 지역을 비교합니다. 동의 전 위치 요청이 없는지 확인하고, 직접 동의한 경우에만 [방문 인증](visitor-recommendations.md)을 진행합니다. 위치 권한 거부·재허용, 낮은 정확도, 다른 지역, 인증 성공, 테스트 글 등록·조회·삭제를 확인합니다. 24시간 후 만료와 등록 차단도 확인합니다.
- [ ] **조작과 복구** — 가벼운 탭, 햅틱, 스크롤 중 오작동, 연속 탭 중복 저장, 키보드 가림, 작은 화면과 VoiceOver를 확인합니다. 로컬 네트워크 거부·재허용, 연결 끊김, 서버 오류 후 재시도까지 검증합니다.
- [ ] **운영 준비** — API와 지도 웹을 HTTPS로 설정한 빌드에서 재검증합니다. 로컬 주소와 테스트 계정을 배포 설정에서 제외하고 카카오 도메인·쿼터, DB 백업 복구, 개인정보 처리방침과 위치 사용 안내를 점검합니다.
- [ ] **심사 준비** — 앱 내 계정 삭제와 방문자 글 필터링·신고 처리·사용자 차단·연락처 제공을 구현하고 검증합니다. [앱 심사 지침 1.2 및 5.1.1](https://developer.apple.com/kr/app-store/review/guidelines/)을 확인하고 스크린샷, 지원 URL, 심사용 계정과 설명을 준비합니다.

### 3. 유료 등록과 배포 시점

위 항목과 `npm test`, `npm run build:clients`를 통과하고 앱 종료·데이터 유실·권한 문제·핵심 기능 실패가 남지 않은 시점을 유료 등록 검토 기준으로 삼습니다. 남은 경미한 문제는 영향과 대응 계획을 기록합니다.
사용자가 비용과 일정을 확인한 뒤 [Apple Developer Program](https://developer.apple.com/kr/help/account/membership/programs-overview)에 등록합니다. 이후 배포용 서명과 TestFlight 검증을 진행하고 심사 승인 후 최종 확인을 거쳐 수동으로 출시합니다.

## 국내 서비스 전환 검증 (2026-12-03)

- `npm test`: 71개 통과. 카카오 기본 추천, 지역 이름 구분, 방문 인증의 지역 일치·만료·권한 및 외부 API 비용 차단을 포함합니다.
- `npm run build:clients`: 공통 클라이언트·웹 운영 빌드·모바일 타입 검사 통과.
- 웹·앱 새 여행 화면은 국내/카카오맵만 제공합니다. 테스트 계정의 제주 여행에서 실제 관광·카페·맛집 결과, 장소 저장, 웹 동선 계산과 앱에서 같은 저장 장소 조회를 확인했습니다.
- 웹 카카오 지도와 마커·방문 순서 선이 표시됩니다. 거리와 시간은 직선거리 기반 추정이며 도로 길찾기 검증은 아닙니다.
- 방문자 탭은 제주특별자치도를 카카오로 조회했습니다. 실제 기기 위치 전송·GPS 인증·글 등록은 실행하지 않았습니다.
- 웹과 모바일 앱 직접 주소(`http://localhost:8081/`)에는 검증 중 콘솔 오류가 없었습니다. 인앱 브라우저의 휴대폰 프레임 페이지(`preview.html`)에서는 초기 로딩 시 `MutationObserver.observe` 오류 1건이 재현됐습니다. 출처는 확정하지 못했으며, 이후 로그인·목록·추천 조작은 정상 동작했습니다. 실기기 검증과 별도로 추적할 항목입니다.
