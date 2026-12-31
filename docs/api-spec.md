# PathTrip API Specification

> 이 문서는 PathTrip 서비스의 API 명세를 정의한다.
> 본 문서를 기준으로 Controller, DTO, Swagger 문서를 작성한다.

---

# 1. 공통 규칙

## 1.1 Base URL

```txt
/api/v1
```

---

## 1.2 Authentication

인증이 필요한 API는 JWT Bearer Token을 사용한다. 자동 로그인 시 JWT에는 기기별 로그인 세션 ID가 포함된다. JWT 서명과 만료, 세션 유효 여부, 비밀번호 버전을 함께 확인한다.

```txt
Authorization: Bearer {accessToken}
```

---

## 1.3 Success Response Format

```json
{
  "success": true,
  "data": {}
}
```

---

## 1.4 List Response Format

```json
{
  "success": true,
  "data": [],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 100,
    "totalPages": 10
  }
}
```

---

## 1.5 Error Response Format

```json
{
  "success": false,
  "code": "ERROR_CODE",
  "message": "에러 메시지"
}
```

---

## 1.6 Common Status Code

| Status | Description |
| ------ | ----------- |
| 200    | 요청 성공       |
| 201    | 생성 성공       |
| 204    | 삭제 성공       |
| 400    | 잘못된 요청      |
| 401    | 인증 실패       |
| 403    | 권한 없음       |
| 404    | 리소스 없음      |
| 409    | 중복 또는 충돌    |
| 500    | 서버 오류       |

---

## 1.7 Pagination Query

목록 조회 API는 기본적으로 page / limit 기반 pagination을 사용한다.

| Query | Type   | Required | Default | Description |
| ----- | ------ | -------- | ------- | ----------- |
| page  | number | N        | 1       | 페이지 번호      |
| limit | number | N        | 10      | 페이지 크기      |

---

# 2. Auth API

---

## 2.1 회원가입

### Method

```txt
POST
```

### Endpoint

```txt
/api/v1/auth/signup
```

### Description

사용자는 이메일, 비밀번호, 닉네임을 입력하여 회원가입할 수 있다.
가입과 비밀번호 재설정 시 8자 이상, UTF-8 72바이트 이하, 유니코드 문장부호 또는 기호가 최소 하나 필요하다. 공백과 글자·숫자만으로는 충족하지 않는다. 기존 비밀번호 로그인에는 이 규칙을 소급하지 않는다.
일반 회원가입은 `USER` 역할로 생성되며 요청의 `role` 필드는 허용하지 않는다.
`ADMIN`은 로컬 계정 생성 스크립트 등 서버 측 절차로만 부여한다. 현재는
관리자 전용 API가 없으며 여행 소유권 검사는 역할과 무관하게 적용된다.

### Authentication

불필요

### Request Body

```json
{
  "email": "user@example.com",
  "password": "password1234!",
  "nickname": "pathtrip"
}
```

### Success Response

Status

```txt
201 Created
```

Body

```json
{
  "success": true,
  "data": {
    "id": 1,
    "email": "user@example.com",
    "nickname": "pathtrip",
    "role": "USER"
  }
}
```

### Error Response

```json
{
  "success": false,
  "code": "EMAIL_ALREADY_EXISTS",
  "message": "이미 가입된 이메일입니다."
}
```

---

## 2.2 로그인

### Method

```txt
POST
```

### Endpoint

```txt
/api/v1/auth/login
```

### Description

사용자는 이메일과 비밀번호로 로그인할 수 있다.

### Authentication

불필요

### Request Body

```json
{
  "email": "user@example.com",
  "password": "password1234!"
}
```

### Success Response

Status

```txt
200 OK
```

Body

```json
{
  "success": true,
  "data": {
    "accessToken": "jwt.access.token",
    "user": {
      "id": 1,
      "email": "user@example.com",
      "nickname": "pathtrip",
      "role": "USER"
    }
  }
}
```

### Error Response

```json
{
  "success": false,
  "code": "INVALID_CREDENTIALS",
  "message": "이메일 또는 비밀번호가 올바르지 않습니다."
}
```

### 30일 자동 로그인

로그인 시 `X-PathTrip-Client` 헤더로 `mobile` 또는 `web`을 지정하면 응답에 `sessionId`가 추가된다. 헤더 없는 기존 클라이언트는 위의 단기 JWT만 받는다. 자동 로그인은 마지막 로그인 또는 갱신 후 30일간 유효하고 갱신할 때마다 30일 연장된다. 자동 갱신은 계정의 로그인 활동을 중복 기록하지 않는다.

- iPhone은 로그인 응답의 `refreshToken`과 `sessionId`를 보안 저장소에 보관한다. 갱신·로그아웃 시 두 값을 JSON 본문에 넣는다.
- 웹은 `sessionId`만 본문에 넣는다. 갱신 키는 `/api/v1/auth` 범위의 HttpOnly, SameSite=Strict 쿠키로 수신한다. 운영 환경은 Secure를 사용한다. 웹과 API는 같은 사이트에서 운영하며 `CLIENT_URL`에 등록한 출처로만 요청한다. 로그인·갱신·로그아웃 요청에는 `credentials: 'include'`와 같은 클라이언트 헤더가 필요하다.
- `POST /api/v1/auth/refresh`는 세션을 확인하고 새 `accessToken`을 반환한다. 인증 실패는 401이다. 통신 실패·서버 오류에는 저장된 로그인 정보를 유지한다.
- `POST /api/v1/auth/logout`은 해당 로그인 세션을 삭제하고 204를 반환한다. 로그아웃 후 남은 JWT도 거부한다. 비밀번호를 바꾸거나 재설정하면 모든 기기 세션을 폐기한다.

공통 클라이언트의 `sessionStore`는 기기별 로그인 정보를 읽고 쓰며 JWT는 메모리에서 사용한다. 재실행 시 `restoreSession()`으로 저장소를 확인한 뒤 첫 요청에서 JWT를 다시 받는다. 동시에 여러 요청이 만료되면 갱신 요청 하나를 공유한다. 보호 API의 `401 UNAUTHORIZED`에 한해서만 갱신 후 한 번 더 요청한다. 연결 오류나 서버 장애가 발생한 쓰기 요청은 자동 반복하지 않는다. 로그인 정보가 삭제된 뒤 완료된 응답은 다음 계정에 적용하지 않는다. 로컬 개발 DB에서 `npm test` 후 `node --test tests/integration/session-client.test.mjs`로 JWT 만료와 재실행을 검증할 수 있다.

---

## 2.3 계정 찾기

인증 없이 JSON 본문으로 요청한다. 요청 제한은 IP별 15분에 20회다.

| POST 경로 | 본문 | 결과 |
| --- | --- | --- |
| `/api/v1/auth/recovery/id` | `nickname`, 선택 `emailPrefix` | 활성 계정 한 개와 일치할 때 해당 메일함에 아이디 안내 |
| `/api/v1/auth/recovery/password` | `email` | 가입 메일함으로 8자리 인증번호 발급 |
| `/api/v1/auth/recovery/reset` | `email`, 문자열 `code`, 새 `password` | 200, `changed: true`. 기존 세션과 인증번호 만료. 다시 로그인 필요 |

앞의 두 요청은 일치 여부와 무관하게 202 및 `data.delivery`(email 또는 local)를 반환한다. 계정별 같은 종류의 메일은 60초 간격으로 제한한다. 발송 설정이 없으면 503 `RECOVERY_UNAVAILABLE`을 반환한다. 인증번호는 10분간 한 번만 유효하며 재발급 또는 5회 오입력 시 무효화된다. 만료·불일치·미등록은 400 `INVALID_RESET_CODE`로 동일하게 처리한다.

# 3. Users API

본인 토큰으로만 접근한다. 회원가입, 로그인 및 내 정보의 `avatar` 값은 기본 `null` 또는 여행 아이콘 식별자다.

| 요청 | 입력과 결과 |
| --- | --- |
| `PATCH /api/v1/users/me` | `nickname`(2~30자)과 `avatar`(null, plane, camera, island, mountain, compass, tent)를 받아 변경된 공개 프로필을 반환한다. |
| `PATCH /api/v1/users/me/password` | `currentPassword`와 다른 새 `password`를 검증한다. 성공 시 `changed: true`와 함께 기존 세션과 재설정 번호를 만료한다. 15분당 계정별 10회로 제한한다. |
| `GET /api/v1/users/me/history?kind=travel&page=1` | `kind`는 travel 또는 account이며, 생성일 역순으로 최대 20건의 `items`와 `hasMore`를 반환한다. |

프로필 수정 시 `profilePhoto`는 선택 사항이다. 클라이언트는 사진을 정사각형으로 줄여 JPEG 데이터 URL로 전송한다. 서버는 512 KiB 이내의 문자열과 최대 1,048,576픽셀만 허용하고 320×320 JPEG로 재인코딩한다. 사진을 보낼 때 `avatar`는 null이다. `profilePhoto: null`은 제거, 생략은 기존 사진 유지로 처리하며 아이콘을 지정하면 사진이 제거된다. 로그인과 내 프로필 조회·수정 응답에만 본인 사진이 포함된다.

가입 및 프로필 수정 시 닉네임이 중복되면 `409 NICKNAME_ALREADY_EXISTS`를 반환한다. 앞뒤 공백, 영문 대소문자와 전각·반각 등 NFKC 호환 표기는 같은 닉네임으로 본다. 아이디 찾기도 동일한 기준을 사용한다.

| 활동 기록 관리 | 동작 |
| --- | --- |
| `GET /api/v1/users/me/history?kind=travel&trash=true&page=1` | 선택한 분류에서 복원 가능한 기록만 반환한다. 각 항목에 만료 시각 `purgeAt`이 포함된다. |
| `DELETE /api/v1/users/me/history/:kind/:id` | 기록을 휴지통으로 옮기고 서버 시각 기준 30일 뒤의 `purgeAt`을 반환한다. |
| `POST /api/v1/users/me/history/:kind/:id/restore` | 만료 전 복원하고 `purgeAt: null`을 반환한다. |

`kind`는 travel 또는 account이며 `id`는 목록에서 받은 기록 ID다. 원본 여행·장소·동선 ID와 구분한다. 타인 기록, 만료된 기록, 이미 처리된 요청은 404를 반환한다. 삭제와 복원으로 원본 여행 정보가 바뀌지 않는다.

기록에는 `id`, `action`, `createdAt`이 있다. 여행 기록(TRIP, PLACE, ROUTE)은 `title`, `tripId`, `tripTitle`을 포함한다. 계정 기록(LOGIN, PROFILE_UPDATED, PASSWORD_CHANGED, PASSWORD_RESET)은 비밀번호, IP, 토큰, 과거 프로필 값을 담지 않는다.

---

## 3.1 내 정보 조회

### Method

```txt
GET
```

### Endpoint

```txt
/api/v1/users/me
```

### Description

로그인한 사용자는 자신의 정보를 조회할 수 있다.

### Authentication

JWT Required

### Success Response

Status

```txt
200 OK
```

Body

```json
{
  "success": true,
  "data": {
    "id": 1,
    "email": "user@example.com",
    "nickname": "pathtrip",
    "role": "USER"
  }
}
```

### Error Response

```json
{
  "success": false,
  "code": "UNAUTHORIZED",
  "message": "인증이 필요합니다."
}
```

---

# 4. Trips API

---

## 4.1 여행 생성

### Method

```txt
POST
```

### Endpoint

```txt
/api/v1/trips
```

### Description

로그인한 사용자는 여행 일정을 생성할 수 있다.

선택 필드 `destinationType`은 `DOMESTIC`(기본값) / `INTERNATIONAL`,
`mapPreference`는 `AUTO`(기본값) / `KAKAO` / `GOOGLE`이다.
자동 선택은 국내 카카오·해외 구글이며, 직접 선택한 지도는 여행 구분보다 우선한다.
두 필드는 여행 목록·상세·수정 응답에도 포함된다.

### Authentication

JWT Required

### Request Body

```json
{
  "title": "제주 여행",
  "region": "제주",
  "startDate": "2026-06-01",
  "endDate": "2026-06-03"
}
```

### Success Response

Status

```txt
201 Created
```

Body

```json
{
  "success": true,
  "data": {
    "tripId": 1
  }
}
```

### Error Response

```json
{
  "success": false,
  "code": "INVALID_DATE_RANGE",
  "message": "날짜 범위가 올바르지 않습니다."
}
```

---

## 4.2 여행 목록 조회

목록의 `placeCount`는 삭제되지 않은 장소와 직접 찍은 핀의 합계다. 좌표와 주소는 반환하지 않는다.

### Method

```txt
GET
```

### Endpoint

```txt
/api/v1/trips
```

### Description

로그인한 사용자는 자신이 생성한 여행 목록을 조회할 수 있다.

### Authentication

JWT Required

### Query Parameters

| Name  | Type   | Required | Description |
| ----- | ------ | -------- | ----------- |
| page  | number | N        | 페이지 번호      |
| limit | number | N        | 페이지 크기      |

### Success Response

Status

```txt
200 OK
```

Body

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "title": "제주 여행",
      "region": "제주",
      "placeCount": 3,
      "startDate": "2026-06-01",
      "endDate": "2026-06-03"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 1,
    "totalPages": 1
  }
}
```

---

## 4.3 여행 상세 조회

### Method

```txt
GET
```

### Endpoint

```txt
/api/v1/trips/:tripId
```

### Description

로그인한 사용자는 특정 여행의 상세 정보를 조회할 수 있다.

### Authentication

JWT Required

### Path Parameters

| Name   | Type   | Description |
| ------ | ------ | ----------- |
| tripId | number | 여행 ID       |

### Success Response

Status

```txt
200 OK
```

Body

```json
{
  "success": true,
  "data": {
    "id": 1,
    "title": "제주 여행",
    "region": "제주",
    "startDate": "2026-06-01",
    "endDate": "2026-06-03",
    "places": []
  }
}
```

### Error Response

```json
{
  "success": false,
  "code": "TRIP_NOT_FOUND",
  "message": "여행을 찾을 수 없습니다."
}
```

---

## 4.4 여행 수정

### Method

```txt
PATCH
```

### Endpoint

```txt
/api/v1/trips/:tripId
```

### Description

로그인한 사용자는 자신이 생성한 여행 정보를 수정할 수 있다.

`destinationType`, `mapPreference`도 선택적으로 변경할 수 있다.
예: `{"destinationType":"INTERNATIONAL","mapPreference":"AUTO"}`.

### Authentication

JWT Required

### Path Parameters

| Name   | Type   | Description |
| ------ | ------ | ----------- |
| tripId | number | 여행 ID       |

### Request Body

```json
{
  "title": "제주 가족 여행",
  "region": "제주",
  "startDate": "2026-06-01",
  "endDate": "2026-06-04"
}
```

### Success Response

Status

```txt
200 OK
```

Body

```json
{
  "success": true,
  "data": {
    "id": 1,
    "title": "제주 가족 여행",
    "region": "제주",
    "startDate": "2026-06-01",
    "endDate": "2026-06-04"
  }
}
```

---

## 4.5 여행 삭제

### Method

```txt
DELETE
```

### Endpoint

```txt
/api/v1/trips/:tripId
```

### Description

로그인한 사용자는 자신의 여행을 삭제 보관함으로 옮길 수 있다. 요청 본문은 없다. 여행에 삭제 시각을 기록하여 목록, 여행 상세, 연관 활동 및 공개 동선 게시물에서 제외한다. 개별 활동 기록의 30일 휴지통과 분리하며 여행은 자동으로 영구 삭제하지 않는다.
잘못된 ID는 400 `INVALID_INPUT`, 미인증은 401 `UNAUTHORIZED`, 타인 여행은 403 `FORBIDDEN`, 없거나 이미 삭제된 여행은 404 `TRIP_NOT_FOUND`를 반환한다.

### Authentication

JWT Required

### Path Parameters

| Name   | Type   | Description |
| ------ | ------ | ----------- |
| tripId | number | 여행 ID       |

### Success Response

Status

```txt
204 No Content
```

### Error Response

```json
{
  "success": false,
  "code": "TRIP_NOT_FOUND",
  "message": "여행을 찾을 수 없습니다."
}
```

---

## 4.6 여행 삭제 보관함

- `GET /api/v1/trips/trash?page=1&limit=10`은 본인이 삭제한 여행만 삭제 시각과 ID 내림차순으로 반환한다. 일반 목록과 같은 페이지 정보와 항목에 UTC 기준 `deletedAt`을 추가한다. `limit`은 1~100이다.
- `POST /api/v1/trips/:tripId/restore`는 본문 없이 삭제한 여행을 복원하고 204를 반환한다. 장소, 순서, 동선, 기존 공개 게시물은 유지되며 복원 후 다시 보인다. 개별 삭제한 장소나 활동 기록은 복원하지 않는다.
- 로그인하지 않으면 401, 유효하지 않은 ID나 페이지는 400이다. 타인 소유이거나 삭제 보관함에 없는 여행은 복원 시 404 `TRIP_NOT_FOUND`를 반환한다.

---

# 5. Places API

---

## 국내 여행 장소 일괄 추가

`POST /api/v1/trips/:tripId/places/batch`는 본인의 국내 여행에만 사용할 수 있다. 사용자가 검토 목록을 최종 승인한 시점에 한 번 요청한다. 본문은 `{ "places": [...] }`이며 각 항목은 아래 단일 장소 등록과 같은 필드를 사용하되 `googlePlaceId`는 허용하지 않는다. 한 번에 1~500개를 받고 지도에 표시할 수 있는 여행당 500곳을 초과하면 거절한다.

모든 항목을 검사하고 한 트랜잭션에서 추가한다. 이름(NFKC·소문자·양끝 공백 제거)과 좌표(소수점 다섯 자리)가 같은 장소는 기존 장소와 요청 안에서 한 번만 처리한다. 같은 요청을 동시에 승인하거나 응답 유실로 다시 전송해도 중복 생성되지 않는다. 201 응답의 `addedCount`는 실제 추가 수이며 `places`는 저장 후 여행의 전체 장소 목록이다. 삭제된 장소는 다시 담을 수 있다.

## 5.1 장소 추가

### Method

```txt
POST
```

### Endpoint

```txt
/api/v1/trips/:tripId/places
```

### Description

사용자는 특정 여행 일정에 방문 장소를 추가할 수 있다.

### Authentication

JWT Required

### Path Parameters

| Name   | Type   | Description |
| ------ | ------ | ----------- |
| tripId | number | 여행 ID       |

### Request Body

```json
{
  "name": "협재해수욕장",
  "category": "TOURIST_SPOT",
  "address": "제주특별자치도 제주시 한림읍 협재리",
  "latitude": 33.393,
  "longitude": 126.239,
  "priority": "HIGH",
  "stayTimeMinutes": 60
}
```

### Success Response

Status

```txt
201 Created
```

Body

```json
{
  "success": true,
  "data": {
    "placeId": 1
  }
}
```

### Error Response

```json
{
  "success": false,
  "code": "INVALID_COORDINATE",
  "message": "좌표 값이 올바르지 않습니다."
}
```

---

## 5.2 장소 목록 조회

### Method

```txt
GET
```

### Endpoint

```txt
/api/v1/trips/:tripId/places
```

### Description

사용자는 특정 여행에 등록된 장소 목록을 조회할 수 있다.

### Authentication

JWT Required

### Path Parameters

| Name   | Type   | Description |
| ------ | ------ | ----------- |
| tripId | number | 여행 ID       |

### Success Response

Status

```txt
200 OK
```

Body

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "협재해수욕장",
      "category": "TOURIST_SPOT",
      "address": "제주특별자치도 제주시 한림읍 협재리",
      "latitude": 33.393,
      "longitude": 126.239,
      "priority": "HIGH",
      "stayTimeMinutes": 60
    }
  ]
}
```

---

## 5.3 장소 상세 조회

### Method

```txt
GET
```

### Endpoint

```txt
/api/v1/places/:placeId
```

### Description

사용자는 특정 장소의 상세 정보를 조회할 수 있다.

### Authentication

JWT Required

### Path Parameters

| Name    | Type   | Description |
| ------- | ------ | ----------- |
| placeId | number | 장소 ID       |

### Success Response

Status

```txt
200 OK
```

Body

```json
{
  "success": true,
  "data": {
    "id": 1,
    "name": "협재해수욕장",
    "category": "TOURIST_SPOT",
    "address": "제주특별자치도 제주시 한림읍 협재리",
    "latitude": 33.393,
    "longitude": 126.239,
    "priority": "HIGH",
    "stayTimeMinutes": 60
  }
}
```

---

## 5.4 장소 수정

### Method

```txt
PATCH
```

### Endpoint

```txt
/api/v1/places/:placeId
```

### Description

사용자는 자신이 추가한 장소 정보를 수정할 수 있다.

### Authentication

JWT Required

### Path Parameters

| Name    | Type   | Description |
| ------- | ------ | ----------- |
| placeId | number | 장소 ID       |

### Request Body

```json
{
  "name": "협재 해수욕장",
  "priority": "MEDIUM",
  "stayTimeMinutes": 90
}
```

### Success Response

Status

```txt
200 OK
```

Body

```json
{
  "success": true,
  "data": {
    "id": 1,
    "name": "협재 해수욕장",
    "priority": "MEDIUM",
    "stayTimeMinutes": 90
  }
}
```

---

## 5.5 장소 삭제

### Method

```txt
DELETE
```

### Endpoint

```txt
/api/v1/places/:placeId
```

### Description

사용자는 자신이 추가한 장소를 삭제할 수 있다.

### Authentication

JWT Required

### Path Parameters

| Name    | Type   | Description |
| ------- | ------ | ----------- |
| placeId | number | 장소 ID       |

### Success Response

Status

```txt
204 No Content
```

---

# 6. Maps API

---

## 6.1 장소 키워드 검색

> `provider=KAKAO`(기본값)는 카카오 Local API, `provider=GOOGLE`은 Google Places API (New)를 사용한다.
> 각각 서버의 `KAKAO_MAP_REST_API_KEY`, `GOOGLE_PLACES_API_KEY` 설정이 필요하다.
> 선택한 공급자가 실패해도 다른 공급자로 자동 전환하지 않는다.

### Method

```txt
GET
```

### Endpoint

```txt
/api/v1/maps/search
```

### Description

사용자는 키워드를 입력하여 장소를 검색할 수 있다.

### Authentication

JWT Required

### Query Parameters

| Name | Type   | Required | Description |
| ---- | ------ | -------- | ----------- |
| q    | string | Y        | 검색 키워드      |
| provider | string | N | `KAKAO` 또는 `GOOGLE`, 기본값 `KAKAO` |

### Success Response

Status

```txt
200 OK
```

Body

```json
{
  "success": true,
  "data": [
    {
      "name": "협재해수욕장",
      "address": "제주특별자치도 제주시 한림읍 협재리",
      "latitude": 33.393,
      "longitude": 126.239
    }
  ]
}
```

### Error Response

```json
{
  "success": false,
  "code": "MAP_API_ERROR",
  "message": "지도 API 요청에 실패했습니다."
}
```

---

## 6.2 주소 기반 좌표 변환

### Method

```txt
GET
```

### Endpoint

```txt
/api/v1/maps/geocode
```

### Description

사용자는 주소를 입력하여 위도와 경도를 조회할 수 있다.

### Authentication

JWT Required

### Query Parameters

| Name    | Type   | Required | Description |
| ------- | ------ | -------- | ----------- |
| address | string | Y        | 주소          |

### Success Response

Status

```txt
200 OK
```

Body

```json
{
  "success": true,
  "data": {
    "address": "제주특별자치도 제주시 한림읍 협재리",
    "latitude": 33.393,
    "longitude": 126.239
  }
}
```

---

# 7. Routes API

---

## 7.1 자동 동선 추천

국내 자동차·도보·자전거는 [도로망 기반 길찾기](road-routing.md)를 사용한다. 기존 분 단위 필드와 함께 `transportType`, `totalMoveTimeSeconds`, 장소의 `moveTimeFromPreviousSeconds`, 방문 순서대로 배열한 `legs`가 반환된다. 첫 장소까지의 이동은 합계에서 제외한다. 대중교통은 기존 참고값만 반환한다.

각 구간에는 `points`(경도, 위도 쌍의 배열), `distanceMeters`, `durationSeconds`, `startGapMeters`, `endGapMeters`가 있다. `steps`의 각 항목에는 한국어 `text`, 방향 코드 `sign`, 경로 시작 인덱스 `index`, 거리 `distanceMeters`, 시간 `durationSeconds`가 있다. 마지막 방향 코드 4는 도착이다. 경로 없음은 422, 엔진 사용 불가는 503을 반환한다.

### Method

```txt
POST
```

### Endpoint

```txt
/api/v1/trips/:tripId/routes/recommend
```

### Description

여행에 등록된 장소를 기반으로 효율적인 추천 동선을 생성한다.

### Authentication

JWT Required

### Path Parameters

| Name   | Type   | Description |
| ------ | ------ | ----------- |
| tripId | number | 여행 ID       |

### Request Body

```json
{
  "startTime": "2026-06-01T09:00:00Z",
  "transportType": "CAR",
  "optimizationType": "TIME"
}
```

### Success Response

Status

```txt
200 OK
```

Body

```json
{
  "success": true,
  "data": {
    "recommendedPlaces": [
      {
        "placeId": 1,
        "name": "협재해수욕장",
        "visitOrder": 1,
        "estimatedArrivalTime": "2026-06-01T09:30:00Z",
        "moveTimeFromPreviousMinutes": 30,
        "distanceFromPreviousMeters": 12000
      }
    ],
    "totalMoveTimeMinutes": 90,
    "totalDistanceMeters": 25000
  }
}
```

### Error Response

```json
{
  "success": false,
  "code": "NOT_ENOUGH_PLACES",
  "message": "동선 추천을 위해 최소 2개 이상의 장소가 필요합니다."
}
```

---

### 현재 위치에서 한 장소까지 길안내

`POST /api/v1/trips/:tripId/routes/navigate`는 로그인한 여행 소유자만 호출한다. 본문에 `placeId`, `transportType`(CAR, WALK, BICYCLE), `origin`(latitude, longitude)을 담는다. 최초 안내와 재탐색에 같은 요청을 사용한다. 응답은 위의 구간 한 개이며 현재 위치를 DB에 쓰지 않는다.

### 대중교통 구간 검색

`POST /api/v1/trips/:tripId/routes/transit`는 국내 여행 소유자만 호출한다. `placeId`와 `origin`은 길안내와 동일하고, `transportType`은 `BUS`, `SUBWAY`, `MIXED` 중 하나다. 혼합은 두 종류를 모두 이용하며 탑승 순서는 경로에 따라 달라진다. 출발 위치는 저장하지 않는다.

- `rides`는 승차 순서로 수단, 노선, 방향, 승차·하차 지점을 제공한다. `walks[i]`는 i번째 탑승 전의 보행 경로, 마지막 항목은 하차 후 목적지까지의 보행 경로다. 같은 지점에서 갈아타거나 같은 이름의 인접 전철역에서 환승할 때는 내부 통로와 거리 계산을 생략하고 해당 보행 구간은 `null`이다.
- [OpenStreetMap 기여자](https://www.openstreetmap.org/copyright)의 국내 정류장 순서와 운행 방향을 사용한다. 최대 3회 탑승까지 탐색하며 상위 후보의 도보 연결은 GraphHopper로 확인한다. 시간표와 실시간 배차가 없어 대중교통 소요 시간과 도착 시각은 제공하지 않는다.
- 노선 파일이 없으면 503, 적절한 도보 연결이나 노선 조합을 찾지 못하면 422를 반환한다. 서비스 지역과 노선 정보에 누락이 있을 수 있으며 현장 운행 여부를 확인해야 한다.
- 로컬 준비는 `npm run routes:prepare` 후 별도 Python 3 환경에 `python3 -m pip install osmium==4.4.0`을 실행하고 같은 환경에서 `npm run routes:transit`을 실행한다. 생성한 `temp/routing/transit.json`은 Git에 올리지 않는다. 자료를 갱신한 뒤 서버를 재시작한다. 도로 엔진이 실행 중일 때 `npm test` 후 `node --test tests/integration/road-routing.test.mjs`로 확인한다.

## 7.2 추천 동선 저장

기존 분 단위 요청을 지원한다. 도로 동선은 `transportType`, `totalMoveTimeSeconds`, 각 장소의 `moveTimeFromPreviousSeconds`를 함께 전송한다. 첫 이동은 0이고 전체 초는 구간별 초의 합이어야 한다. 좌표, 현재 위치, 안내 문구는 저장 요청에서 제외한다.

### Method

```txt
POST
```

### Endpoint

```txt
/api/v1/trips/:tripId/routes
```

### Description

사용자는 추천된 동선을 저장할 수 있다.

### Authentication

JWT Required

### Path Parameters

| Name   | Type   | Description |
| ------ | ------ | ----------- |
| tripId | number | 여행 ID       |

### Request Body

```json
{
  "name": "제주 1일차 추천 동선",
  "optimizationType": "TIME",
  "totalDistanceMeters": 25000,
  "totalMoveTimeMinutes": 90,
  "places": [
    {
      "placeId": 1,
      "visitOrder": 1,
      "estimatedArrivalTime": "2026-06-01T09:30:00Z",
      "moveTimeFromPreviousMinutes": 30,
      "distanceFromPreviousMeters": 12000
    }
  ]
}
```

### Success Response

Status

```txt
201 Created
```

Body

```json
{
  "success": true,
  "data": {
    "routeId": 1
  }
}
```

---

## 7.3 추천 동선 조회

### Method

```txt
GET
```

### Endpoint

```txt
/api/v1/trips/:tripId/routes
```

### Description

사용자는 저장된 추천 동선을 조회할 수 있다.

### Authentication

JWT Required

### Path Parameters

| Name   | Type   | Description |
| ------ | ------ | ----------- |
| tripId | number | 여행 ID       |

### Success Response

Status

```txt
200 OK
```

Body

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "제주 1일차 추천 동선",
      "optimizationType": "TIME",
      "totalDistanceMeters": 25000,
      "totalMoveTimeMinutes": 90,
      "places": [
        {
          "placeId": 1,
          "name": "협재해수욕장",
          "visitOrder": 1
        }
      ]
    }
  ]
}
```

---

# 8. Error Code 목록

| Code                      | Description     |
| ------------------------- | --------------- |
| INVALID_INPUT             | 입력값이 올바르지 않음    |
| UNAUTHORIZED              | 인증 필요           |
| FORBIDDEN                 | 권한 없음           |
| EMAIL_ALREADY_EXISTS      | 이미 가입된 이메일      |
| INVALID_CREDENTIALS       | 이메일 또는 비밀번호 불일치 |
| USER_NOT_FOUND            | 사용자 없음          |
| TRIP_NOT_FOUND            | 여행 없음           |
| PLACE_NOT_FOUND           | 장소 없음           |
| ROUTE_NOT_FOUND           | 추천 동선 없음        |
| INVALID_DATE_RANGE        | 날짜 범위 오류        |
| INVALID_COORDINATE        | 좌표 오류           |
| INVALID_PLACE_CATEGORY    | 장소 카테고리 오류      |
| NOT_ENOUGH_PLACES         | 동선 추천 장소 부족     |
| PLACE_COORDINATE_REQUIRED | 장소 좌표 필요        |
| MAP_API_ERROR             | 지도 API 오류       |

---

# 9. 추후 추가 예정 API

## 리뷰 API

```txt
POST /api/v1/places/:placeId/reviews
GET /api/v1/places/:placeId/reviews
```

## 추천 동선 공유 API

```txt
POST /api/v1/routes/:routeId/publish
GET /api/v1/public-routes
POST /api/v1/routes/:routeId/bookmark
```

## 크리에이터 API

```txt
POST /api/v1/creators
GET /api/v1/creators/:creatorId/routes
POST /api/v1/creators/:creatorId/follow
```

## 매장 문의 API

```txt
POST /api/v1/places/:placeId/inquiries
GET /api/v1/places/:placeId/inquiries
```
# 지역별 장소 추천

`GET /api/v1/discovery` — Bearer 인증 필수, 분당 30회 IP 제한.

Query: `region`(1–100자, 필수), `category`(TOURIST_SPOT/RESTAURANT/CAFE/PHOTO_SPOT/HOTEL/ETC, 기본 TOURIST_SPOT), `provider`(GOOGLE/KAKAO, 기본 KAKAO), `sort`(REVIEWS/RATING/RELEVANCE, 기본 REVIEWS), `q`(선택, 최대 100자).

성공: `{ success: true, data: { items: [{ id, name, address, latitude, longitude, category, source, rating, reviewCount, sourceUrl, attributions, googlePlaceId? }], sort, note } }`. 평점·리뷰 수가 없으면 `null`. 카카오는 항상 RELEVANCE. 오류: INVALID_INPUT(400), UNAUTHORIZED(401), MAP_API_ERROR(502 외부 오류/503 키 미설정), 429 요청 제한.

장소 생성 `POST /api/v1/trips/:tripId/places`에 선택 필드 `googlePlaceId`(1–256자 영숫자/밑줄/하이픈)를 추가한다. 기존 필수 입력은 동일하다. ID가 있으면 공급자 정보를 조회해 유효성을 확인하고 이름·주소·좌표 대신 ID만 영구 저장한다. 장소 상세/여행 상세에는 최신 정보 및 `googlePlaceId`, `attributions`를 반환한다. 조회 실패 시 `locationUnavailable: true`이며 좌표를 사용하면 안 된다. Google 장소의 이름/주소/좌표 수정은 INVALID_INPUT(400). 동선 계산은 최신 위치를 가져오지 못하면 MAP_API_ERROR로 중단한다.
# 지역 방문자 추천 API

모두 Bearer 인증 필수. 공통 오류는 INVALID_INPUT(400), UNAUTHORIZED(401), USER_NOT_FOUND(404), 429 요청 제한. 전체 분당 60회, 인증/등록 각각 분당 5회 IP 제한이다. 날짜는 ISO-8601 UTC다.

| Method / endpoint | 요청 | 성공 data | 추가 오류 |
| --- | --- | --- | --- |
| GET `/api/v1/community/regions` | query: `query` 1–100자 | `{ id, label }` 지역 ID와 표시 이름 | REGION_NOT_FOUND(404), MAP_API_ERROR(502/503) |
| POST `/api/v1/community/visits` | `{ regionId, latitude, longitude, accuracy, capturedAt }` | `{ verifiedAt, expiresAt }` | LOCATION_EXPIRED(400), LOCATION_NOT_IN_REGION(403), MAP_API_ERROR(502/503) |
| GET `/api/v1/community/recommendations` | query: `regionId`, `category`, `page=1`, `limit=20`(최대 20) | `{ items, page, totalPages, total, verification }` | — |
| POST `/api/v1/community/recommendations` | `{ regionId, category, placeName, address?, note }` | 201 `{ id }` | VISIT_VERIFICATION_REQUIRED(403) |
| DELETE `/api/v1/community/recommendations/:id` | 양의 정수 ID | 204(본문 없음) | NOT_FOUND(404, 없거나 삭제 권한 없음) |

위치는 위도 -90~90, 경도 -180~180, 정확도 0~100m이며 측정 후 2분 이내여야 한다. 인증 유효기간은 24시간. `regionId`는 국내 지역 조회로 얻은 불투명 ID(최대 256자, `kr_` 접두사)다. 클라이언트가 ID를 직접 만들지 않는다. 카카오 주소 검색의 시·도/시·군·구와 좌표의 법정동 지역을 비교한다. 동명 지역 또는 읍·면·동 이하/상세 주소인 검색은 `REGION_NOT_FOUND`를 반환하므로 시·도를 포함해 입력한다. 해외 지역은 현재 지원하지 않는다. `category`는 장소 추천과 같은 6개 분류. `placeName` 1–150자, `address` 선택 1–300자, `note` 10–1000자. 인증 여부·작성자 ID를 본문에 보내면 거부한다.

목록 항목은 `{ id, placeName, address, category, note, author, userId, mine, verifiedAt, createdAt, canDelete }`이다. `userId`는 신고·차단에 쓰는 공개 작성자 ID이고 `mine`은 본인 여부다. 차단 관계는 양방향으로 적용하며 탈퇴한 작성자도 목록과 전체 개수에서 제외한다. 이메일과 설정한 동네는 공개하지 않는다. `verification`은 요청 회원의 현재 지역 인증 `{ expiresAt }` 또는 null이며 만료된 인증을 반환하지 않는다. 방문자 글은 최신순, 자신의 글 또는 관리자 계정만 삭제 가능. 정확한 위치는 저장·응답하지 않는다. 모든 성공은 204를 제외하고 `{ success: true, data }` 형식이다.

동네 설정과 질문·답변의 경로, 공개 범위 및 방문 인증 표시 기준은 [동네 게시판 API](./neighborhood.md)를 참고한다.

# 외부 지도 API 비용 보호 오류

지도 검색, 추천 탐색, 방문 지역 확인/인증, Google 저장 장소 조회는 서버의 비용 보호 설정을 따른다. 새 HTTP 경로는 추가하지 않는다.

| HTTP | code | 의미 |
| --- | --- | --- |
| 503 | `MAP_REQUESTS_DISABLED` | 공급자 호출 활성화 전. 키가 있어도 외부 요청하지 않음 |
| 429 | `MAP_USAGE_LIMIT_REACHED` | 앱 전체 일간 또는 월간 요청 한도 소진 |
| 503 | `MAP_USAGE_UNAVAILABLE` | 사용량 기록 실패. 외부 요청을 보내지 않음 |

기존 응답의 `{ success: false, code, message }` 형식을 유지한다. Google 저장 장소 목록은 기존 `locationUnavailable` 처리로 해당 위치를 제외한다. 한도와 계정 설정은 [API 비용 보호](api-cost-protection.md)를 참고한다.

### 담은 장소 순서와 수동 동선

- `PUT /api/v1/trips/:tripId/places/order`는 로그인한 국내 여행 소유자 전용입니다. 본문 예시는 `{"previousPlaceIds":[11,12,15],"placeIds":[15,11,12]}`입니다. 변경 전·후 배열은 현재 장소 전체를 중복 없이 포함합니다(2~500곳). 성공 시 200과 `data.placeIds`를 반환합니다.
- 추가와 동일한 여행 잠금과 활성 장소 잠금을 사용합니다. 이미 같은 결과면 재시도에 성공합니다. 목록 또는 순서가 달라지면 409 `PLACE_ORDER_CHANGED`로 중단하고 최신 여행을 다시 불러옵니다. 입력 오류와 해외 여행은 400 `INVALID_INPUT`, 미인증은 401 `UNAUTHORIZED`, 타인 소유는 403 `FORBIDDEN`, 없는 여행은 404 `TRIP_NOT_FOUND`입니다.
- 여행 상세의 `hasCustomOrder`로 수동 정렬 여부를 확인합니다. 여행 상세·장소 목록·일괄 추가가 같은 순서를 반환합니다. 새 장소는 뒤에 붙습니다. 동선 추천·저장 시 `optimizationType: "MANUAL"`을 보내면 현재 순서로 이동 거리와 시간을 계산하거나 해당 결과를 저장합니다. 기존 최적화 옵션은 계속 사용할 수 있습니다.
- 로컬 DB에서 마이그레이션과 빌드 후 `ALLOW_LOCAL_DB_TESTS=true node --test tests/integration/place-order.test.mjs`로 동시 변경과 저장 결과를 확인합니다. 임시 계정만 생성하고 정리합니다.

### 여행 크리에이터

모든 경로는 `/api/v1/creators` 아래에 있으며 Bearer 인증이 필요합니다. 조회만으로 계정이 공개되지 않습니다. 소개 저장, 첫 게시 또는 첫 팔로우 때 닉네임·아이콘·소개·팔로우 관계를 로그인한 회원이 볼 수 있게 됩니다. 이메일·계정 사진·역할·개인 활동 기록은 반환하지 않습니다.

| 메서드와 경로 | 요청 | 성공 응답 |
|---|---|---|
| GET `/:id` | 본인 또는 참여한 회원 ID | 200, `id, nickname, avatar, bio, isFollowing, postCount, followerCount, followingCount` |
| PATCH `/me` | `{bio}`, 0~120자 | 200, 내 크리에이터 프로필 |
| PUT 또는 DELETE `/:id/follow` | 상대방 ID, 본문 없음 | 200, `{isFollowing}`, 팔로우 또는 취소. 중복 요청을 허용합니다. |
| GET `/:id/people` | `kind=followers` 또는 `kind=following`, page, limit | 200, 회원 목록. 각 항목은 `id, nickname, avatar` |
| GET `/posts` | page, limit, `scope=all`(기본) 또는 `scope=following`. 특정 프로필에는 `authorId`와 전체 범위를 사용합니다. | 200, 최신순 게시물 목록. `id, author, title, description, region, stops, createdAt` |
| POST `/posts` | `{tripId, routeId?, region, stops: [{placeId, name}], title, description}` | 201, `{id}` |
| PATCH `/posts/:id` | `{title, description}` | 200, `{id}`, 본인 글만 수정 |
| DELETE `/posts/:id` | 본문 없음 | 204, 본인 글만 즉시 삭제. 원본 여행은 유지합니다. |

- 목록은 `data` 배열과 `meta`(page, limit, total, totalPages)를 반환합니다. page는 1부터, limit은 기본 10, 최대 30입니다. 게시물의 author는 회원 목록과 같은 필드, stops는 순서대로 나열한 장소 이름 배열입니다.
- 게시할 제목은 1~80자, 설명은 1~1,500자입니다. 서버가 본인의 국내 여행에서 확인한 지역·장소명 2~500개만 복사합니다. routeId를 지정하면 해당 여행에 저장한 동선 순서, 생략하면 현재 담은 순서와 일치해야 합니다. 삭제된 장소나 Google 참조는 새로 게시할 수 없습니다. 게시 후 장소를 수정해도 게시한 이름은 유지됩니다. 여행 삭제 시 게시물도 목록에서 숨깁니다.
- 잘못된 입력이나 자기 팔로우는 400 `INVALID_INPUT`, 미인증은 401 `UNAUTHORIZED`, 참여하지 않은 상대는 404 `USER_NOT_FOUND`, 타인·해외·삭제된 여행은 404 `TRIP_NOT_FOUND`, 타인·삭제된 글 변경은 404 `NOT_FOUND`, 미리 확인한 지역·이름·순서와 실제 동선이 다르면 409 `PLACE_ORDER_CHANGED`를 반환합니다.
- 마이그레이션과 빌드 후 `ALLOW_LOCAL_DB_TESTS=true node --test tests/integration/creators.test.mjs`로 두 임시 회원의 동선 공개 범위·팔로우·소유권을 검증합니다.

### 지도에서 직접 찍은 핀

- 로그인한 회원은 `POST /api/v1/maps/reverse` 본문에 `latitude`, `longitude`를 숫자로 보냅니다. [카카오 좌표→주소 변환](https://developers.kakao.com/docs/ko/local/dev-guide#coord-to-address)은 기존 KAKAO_LOCAL 한도를 사용합니다. 도로명 우선, 지번 대체 순으로 `{address}`를 반환합니다. 주소가 없는 좌표에는 null을 반환합니다. 좌표 범위 검사는 국내 서비스 영역을 대략 제한하며 접근 가능 여부를 보증하지 않습니다.
- 국내 여행의 단건·일괄 장소 추가 요청에 `isMapPin: true`를 지정하면 좌표, 직접 지은 이름과 분류, 선택 사항인 주소와 `accessNote`(진입 방법과 주의사항, 1~1,000자)를 남길 수 있습니다. 주소 조회 실패 시에도 저장할 수 있습니다. Google 장소 ID와 결합할 수 없습니다.
- `PATCH /api/v1/places/{placeId}`에서 본인 핀의 이름·좌표·분류·주소와 설명을 고칠 수 있습니다. 주소와 설명은 null로 지웁니다. 일반 장소에 핀 설명을 추가할 수 없습니다. 핀은 기존 방문 순서와 동선 계산에 포함됩니다.
- 로컬 마이그레이션과 빌드 후 `ALLOW_LOCAL_DB_TESTS=true node --test tests/integration/map-pin.test.mjs`로 테스트합니다. 자동 검증은 외부 주소 요청을 모의 처리합니다.
