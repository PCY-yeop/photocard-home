# 내집쇼츠 작업 기록 (HANDOFF)

다음 작업자(Codex 등)가 이어받을 수 있게 작업 내용을 남깁니다. 최신 항목을 위에 추가하세요.

---

## 2026-11-30 · PC 레이아웃과 접수 직접 추가 (Claude Code)

검수에서 빠진 것으로 확인된 PC 레이아웃과 전화·문자 접수 직접 추가를 구현했어요. 원격 DB 쓰기, 마이그레이션 적용, 배포, 커밋, 문자 발송은 하지 않았어요.

### 구현한 것
- **고객 PC 레이아웃** (1024px 이상, 그보다 좁으면 기존 모바일 화면 그대로)
  - 홈과 관리자는 최대 1200px 폭, 상세와 폼은 760px 폭으로 가운데 정렬.
  - 홈: '추천 분양 현장' 제목과 지역 필터가 한 줄에 있고, 카드는 사진이 위에 있는 3열.
    - 카드는 모바일과 같은 컴포넌트를 쓰고 CSS만 바꿨어요.
    - 모바일에서는 지역 탭이 제목 위에 오도록 순서를 유지했어요.
  - PC 홈에는 하단 고정 전화·문자 버튼이 없고, 대신 상단바 오른쪽에 '전화 상담 1800-6988'(문자번호를 설정하면 '문자 문의'도)이 나와요.
  - 상세의 방문 문의·방문예약 하단 버튼은 760px 폭에 맞춰 남겨 두었어요.
- **관리자 PC 나란히 보기**: `/admin`, `/admin/sites/new`, `/admin/sites/:id`에서 왼쪽에 현장 목록(400px), 오른쪽에 편집 화면이 나와요.
  - 선택한 현장은 목록에서 강조돼요.
  - 저장하면 목록과 편집 화면을 DB에서 다시 불러와요.
  - 새 현장을 저장하면 그 현장의 수정 주소로 이동해요.
  - 편집 중인 현장을 목록에서 삭제하면 빈 편집 영역으로 돌아가요.
- **접수 직접 추가**: 접수함의 '직접 추가' 버튼에서 `/admin/requests/new`로 들어가요.
  - 입력 항목: 접수 경로(전화·문자), 요청 종류, 현장(비공개 현장 포함), 해당 현장의 활성 평형(또는 미정), 이름, 연락처, 방문 날짜·시간(방문예약만), 처리 상태, 메모, 고객 동의 확인.
  - 일반전화도 받을 수 있게 연락처는 숫자 8~15자리로 확인해요.
  - 지난 시각으로도 기록할 수 있고, 바로 '예약 확정'으로 저장할 수 있어요. 예약 확정은 방문예약에만 있어요.
  - 직접 추가한 접수는 관리자 SMS 알림을 만들지 않아요.
  - 접수함 목록에는 '전화'·'문자' 배지가, 상세에는 '접수 경로'가 나와요.
- **데모 모드**: 아이디 `admin`·`user`로도 로그인돼요(비밀번호 `demo1234`).
- **버그 수정**: 연락처 입력 서식이 휴대폰 번호만 가정해서 `02-123-4567`이 `021-2345-67`로 바뀌던 문제를 고쳤어요. 서울 02 번호와 1588·1800 대표번호도 맞게 나뉘어요.

### 새 마이그레이션 (미적용)
`supabase/migrations/20261201_njs_manual_requests.sql`
- `njs_requests.source` 열 추가: `web` / `phone` / `sms`. 기존 행은 `web`이 돼요.
- 관리자 INSERT 정책 `njs_admin_insert_requests` 추가: 관리자는 `phone`·`sms` 접수를 아무 현장에나, 상태와 시각 제한 없이 넣을 수 있어요. 테이블 제약(동의 필수, 예약 확정은 방문예약만, 타입은 같은 현장)은 그대로 적용돼요.
- 고객 INSERT 정책 `njs_submit_request`에 `source = 'web'` 조건 추가.
  - `anon`에는 `source`·`status` 열 INSERT 권한이 없고, `authenticated`에만 줘요. 실제 허용 여부는 정책이 정해요.
- SMS 대기열 트리거가 `source = 'web'`인 방문예약에만 알림을 만들도록 함수를 교체(`create or replace`).
- **이 마이그레이션을 적용하기 전에는** 원격에서 '직접 추가'를 누르면 "직접 추가 기능에 필요한 DB 변경(20261201 마이그레이션)이 아직 적용되지 않았어요."가 나와요. 나머지 기능은 영향이 없어요(`source`가 없으면 `web`으로 읽어요).

### 변경한 파일
- 신규
  - `supabase/migrations/20261201_njs_manual_requests.sql`
  - `src/pages/admin/AdminRequestNew.tsx`
  - `src/lib/useMediaQuery.ts`
- 수정
  - 공통·고객 화면: `src/App.tsx`(PC 폭 구분), `src/router.ts`(`/admin/requests/new`), `src/types.ts`(`RequestSource`, `AdminNewRequest`), `src/pages/Home.tsx`(제목·지역 필터 묶음), `src/components/Header.tsx`(PC 상단 상담 버튼), `src/styles.css`(PC 구간 추가)
  - 데이터: `src/data/backend.ts`, `supabaseBackend.ts`, `demoBackend.ts`(`adminCreateRequest`, `source`)
  - 관리자: `src/pages/admin/AdminApp.tsx`(나란히 보기), `AdminSites.tsx`, `AdminSiteEdit.tsx`(나란히 보기용 모드), `AdminRequests.tsx`(직접 추가 버튼·경로 표시), `AdminLayout.tsx`(데모 안내 문구)
  - 기타: `src/lib/phone.ts`, `scripts/test-db-policies.mjs`(+3개)

### 검증 결과
- `npm run build` 통과, `npm run test:sms` 6개 통과, `npm run test:db` 17개 통과.
  - 새로 추가한 3개: 관리자 직접 추가 허용(비공개 현장, 지난 시각, 바로 예약 확정), 문의 '예약 확정'과 다른 현장 타입은 거부, 직접 추가 방문예약은 알림 0건이고 웹 방문예약은 1건, 비로그인과 권한 없는 사용자는 `source`·`status`를 지정할 수 없음.
- **브라우저, 데모 데이터, 1440px**
  - 홈: 앱 폭 1200px, 제목과 지역 필터가 같은 줄, 카드 3열(사진 363×272), 하단 고정 버튼 숨김, 상단 전화 버튼.
  - 상세: 760px 폭, 하단 버튼도 760px.
  - 관리자: 아이디 `admin`으로 로그인됨. 목록 400px + 편집 800px이 나란히 보임.
  - 나란히 보기 동작: 현장명 수정 후 저장하면 목록과 편집 화면에 반영됨. 새 현장 저장 후 해당 주소로 이동해 목록 맨 위에 선택된 채로 나옴. 편집 중인 현장을 삭제하면 '현장을 선택하세요'로 돌아감.
  - 직접 추가: 빈 저장 시 오류 5개. 비공개 현장에 전화·방문예약을 지난 시각과 '예약 확정'으로 저장하면 상세로 이동하고, 목록에 '전화' 배지가 붙고, 알림은 0건.
- **브라우저 1024px**: 홈 3열, 관리자 나란히 보기, 가로 넘침 없음.
- **브라우저 390px**
  - 홈: 지역 탭이 제목 위, 탭 44px, 카드 358×92·사진 82×64, 하단 고정 버튼 있음, 상단 상담 버튼 숨김.
  - 관리자: 나란히 보기 없이 기존처럼 목록과 편집이 각각 한 화면.
- **브라우저 320px**: 홈, 상세, 관리자 목록, 접수함, 직접 추가 모두 가로 넘침 없음.
- **원격 연결(5173), 1440px**: 공개 뷰 요청은 200(0건), 빈 상태 문구 표시, 1200px 폭, 하단 고정 버튼 없음.
  - 이 서버는 스타일 파일을 고치는 도중 상태를 캐시해서 처음에는 예전 CSS를 보여줬어요. 파일 수정 시각을 갱신한 뒤 정상으로 나왔어요.

### 미검증 / 남은 것
- 원격에서 관리자 로그인(`gi4859`), 현장·평형 저장, 사진 업로드, 직접 추가: 로그인과 원격 쓰기가 필요해서 하지 않았어요. 직접 추가는 위 마이그레이션 적용이 먼저예요.
- 나란히 보기에서 저장하지 않은 수정이 있는 채로 다른 현장을 누르면 확인 없이 버려져요.
- 768~1023px(태블릿)은 모바일 화면(480px 폭)으로 보여요.
- 운영 사이트(내집쇼츠.kr)는 여전히 1차 프로토타입(`bcd69e7`)이에요.

---

## 2026-11-30 · 비공개 분양가 API 차단 (Claude Code)

원격 DB에는 아무것도 적용하거나 쓰지 않았어요. 커밋도 하지 않았어요.

### 문제
- RLS는 행 단위로만 거르고 열은 거르지 못해요. 그래서 비로그인 사용자가 공개 현장 행을 읽을 수 있으면 `price` 열도 함께 받을 수 있었어요.
- 화면에서만 가리면 REST API(`/rest/v1/njs_sites?select=price`)를 직접 호출해 가격을 읽을 수 있는 구조였어요.
- 타입별 가격(`njs_site_types.price`)도 같은 문제였어요.

### 수정 내용
- **`supabase/migrations/20261130_njs_details_notifications.sql`에 6번 섹션 '가격 보호' 추가** (같은 트랜잭션)
  - 별도 파일로 나누지 않은 이유: 앞부분만 적용되면 가격이 그대로 노출되는 상태가 생길 수 있어서예요.
  - 공개 뷰 `njs_public_sites`: 공개 현장만, 공개용 열만 보여주고, `price_public = false`이면 `price`를 `''`로 바꿔요.
  - 공개 뷰 `njs_public_site_types`: 공개 현장의 활성 타입만 보여주고, 가격 비공개 현장이면 타입별 `price`를 `''`로 바꿔요.
  - 두 뷰에는 SELECT만 허용했어요. Supabase 기본 권한이 새 뷰에 쓰기 권한까지 주는 것을 명시적으로 회수했어요. `njs_public_sites`는 자동 갱신 가능한 뷰라 쓰기 권한이 남으면 소유자 권한으로 쓰기가 될 수 있어서예요.
  - 원본 테이블은 관리자 전용으로 바꿨어요. 공개 읽기 정책 `njs_read_published_sites`·`njs_read_active_types`를 삭제하고 `anon`의 SELECT를 회수했어요. `authenticated`는 SELECT 권한이 남지만 관리자 정책(`njs_is_admin()`)을 통과한 행만 보여요.
  - 접수 INSERT 정책 `njs_submit_request`를 다시 만들었어요. 기존 정책은 방문자 권한으로 원본 테이블을 읽었는데 이제 읽을 수 없어서, 공개 현장·활성 타입 확인을 security definer 함수 `njs_request_target_ok()`로 옮겼어요. 규칙(공개 현장, 같은 현장의 활성 타입, `status = 'new'`, 미래 희망 일시)은 그대로예요.
- **앱**
  - `src/data/supabaseBackend.ts`: 고객 화면 조회(`listPublicSites`, `getPublicSite`)가 두 공개 뷰를 읽어요. 관리자 조회와 수정은 그대로 원본 테이블을 써요.
  - `src/data/demoBackend.ts`: 데모 공개 조회도 같은 규칙으로 가격을 비워요.
- **테스트**: `scripts/test-db-policies.mjs`(`npm run test:db`)를 추가하고 개발 의존성 `@electric-sql/pglite`를 설치했어요.

### 검증 결과
- `npm run test:db` 14개 통과. 실제 Postgres 엔진(PGlite)에 `naejipshorts-bootstrap.sql` → 마이그레이션을 그대로 실행한 뒤 역할별로 직접 조회했어요. 마이그레이션 문법과 실행도 이때 처음 검증됐어요.
  - **비로그인(anon)**
    - 원본 테이블 `njs_sites`·`njs_site_types` 조회는 `permission denied`.
    - 공개 뷰에서는 가격 비공개 현장의 분양가·타입별 가격이 `''`이고, 비공개 현장과 비활성 타입은 나오지 않음.
    - `where price = '비밀분양가'` 같은 필터로도 0건이라 값을 추측할 수 없음.
    - 공개 뷰를 통한 INSERT·UPDATE·DELETE는 거부됨.
  - **비로그인 접수**: 공개 현장 접수 INSERT는 성공. 비공개 현장, 비활성 타입, 다른 현장의 타입, 지난 희망 일시는 거부. `RETURNING`은 거부. 접수·알림 조회와 알림 함수 실행도 거부.
  - **권한 없는 로그인 사용자**: 원본 테이블 0행, 공개 뷰는 가려진 가격, 가격 수정 0행, 접수 조회 0행.
  - **관리자**
    - 원본 테이블에서 비공개 가격과 타입별 가격을 그대로 조회하고 수정할 수 있음. 비활성 타입도 보임.
    - `price_public`을 켜고 끄면 공개 뷰 결과가 바로 바뀜.
    - 접수 조회와 상태 변경이 됨.
  - **기타**: 방문예약에만 알림 1건이 생기고, 알림은 `service_role`만 꺼낼 수 있으며 두 번 꺼낼 수 없음.
- **대조 실험**: `NJS_CONTROL=1 npm run test:db`로 6번 섹션을 뺀 채 실행하면 첫 테스트에서 실패해요(비로그인이 `price`를 읽을 수 있음). 즉 이 테스트는 노출을 실제로 잡아내요.
- **데모 모드 앱**: 가격 비공개 현장은 공개 조회 결과의 분양가·타입별 가격이 `''`이고, 같은 현장을 관리자로 조회하면 원래 가격이 나옴.
- `npm run build` 통과.

### 검증하지 못한 것 / 주의
- **원격 미적용**: 원격 Supabase(PostgREST)에서는 확인하지 못했어요. 로컬 테스트는 같은 SQL을 실행하지만, Supabase의 역할과 기본 권한은 흉내 낸 것이고 PGlite 버전도 운영과 달라요.
- **원격 연결 시 홈이 실패 상태로 보여요**: 원격에 아직 공개 뷰가 없어서 `.env.local`로 원격에 연결하면 `/rest/v1/njs_public_sites`가 404이고, 홈에 "현장 목록 불러오기에 실패했어요"가 나와요. 마이그레이션을 적용하기 전에는 이 코드를 배포하면 안 돼요.
- **원격의 현재 상태**: 지금 원격은 비로그인도 `njs_sites`를 읽을 수 있어요(Codex 확인: 200). `price_public` 열이 아직 없으니 지금 입력된 가격은 모두 공개 취급이에요. 마이그레이션을 적용하기 전에는 원격에 비공개로 할 가격을 입력하지 마세요.

### 원격 적용 전 확인할 것 (추가)
- 원격의 `njs_read_published_sites`, `njs_read_active_types`, `njs_submit_request` 정책이 bootstrap과 같은 이름·내용인지. 이름이 다르면 `drop policy`에서 실패하고 전체가 취소돼요.
- 원격에서 `njs_sites`를 비로그인으로 직접 읽는 다른 클라이언트가 없는지. 적용 후에는 원본 테이블 읽기가 막혀요.
- 적용 후 확인 쿼리
  - 비로그인 REST `GET /rest/v1/njs_sites?select=price` → 401
  - `GET /rest/v1/njs_public_sites?select=id,price` → 200 (가격 비공개 현장은 `price: ""`)

---

## 2026-11-30 · Supabase 연결 상태 화면 확인 (Claude Code)

Codex가 `.env.local`에 Project URL과 publishable key를 설정한 뒤 진행했어요. 원격 DB는 **읽기만** 했어요. 테스트 접수 등록, 마이그레이션 적용, 관리자 계정 생성, 문자 발송, 코드 변경, 커밋은 하지 않았어요.

### Codex 확인 결과 (전달받은 내용)
- 비로그인 공개 현장·활성 평형 조회: HTTP 200, 각각 0건
- 비로그인 `njs_requests` 조회: HTTP 401로 차단
- `npm run build` 통과

### 원격 데이터로 확인한 것 (`npm run dev`, 390px, 키가 설정된 상태)
- `.env.local`은 `.gitignore`에 포함됨(키 값은 출력하지 않음). 개발 서버는 `.env.local` 변경을 감지해 자동으로 다시 시작됐음.
- 홈: 데모 표시 없이 Supabase 모드로 열림. `/rest/v1/njs_sites` 요청은 모두 200이었고, 개발 모드에서는 React StrictMode 때문에 같은 요청이 두 번 감.
- 빈 상태: '추천 분양 현장 0곳'과 '공개된 현장이 아직 없어요.'가 보이고, 인천·서울·경기·그외 탭도 각각 'OO 지역에 공개된 현장이 없어요.'로 표시됨. 가로 넘침 없음.
- 콘솔: 새로 불러온 뒤 오류 없음. 탭에 남아 있던 `seed.ts` 등의 오류는 1차 프로토타입 시절 HMR 기록이고 지금 코드와 무관함.
- 없는 현장 주소 `/sites/<임의 UUID>`: 원격 조회는 200(0건)이고 '현장을 찾을 수 없어요'가 나옴. UUID 형식이 아닌 주소는 원격 요청 없이 같은 화면이 나옴. 같은 현장의 예약 폼 주소는 '접수할 수 없는 현장이에요'로 나옴.
- `/admin`: 로그인 화면이 데모 안내나 설정 오류 없이 나옴. 로그인은 시도하지 않았음.

### 로컬 샘플 데이터로 확인한 것 (원격 데이터 아님)
- 키를 비운 두 번째 개발 서버를 띄워 데모 모드로 확인했어요. 이때 Supabase 요청은 0건이었어요.
  - 실행 명령: `VITE_SUPABASE_URL= VITE_SUPABASE_PUBLISHABLE_KEY= npx vite --port 5174`
  - 셸에서 지정한 env가 `.env.local`보다 우선함.
- 쇼츠 3개 + 블로그: 5개 섹션, 사업개요만 펼쳐짐, 쇼츠 가로 스크롤, 블로그 버튼이 하단 고정 버튼에 가리지 않음.
- 평면도 84B 선택: 면적·설명이 바뀌고, 선택한 타입이 '방문예약 요청' 링크에 붙음.
- 쇼츠 1개 · 블로그 없음 · 가격 없음: 사업개요와 평면도만 나오고, 세로 썸네일 한 장.
- 쇼츠 0개 · 블로그 있음 · 가격 비공개: 쇼츠 영역과 분양가 섹션이 없음.
- 내용 없는 현장: 섹션 없이 머리말만 나옴.
- 확인을 마친 뒤 5174 서버는 종료했어요.

### 아직 원격 데이터로 검증하지 않은 것
- 원격 현장이 들어 있을 때의 상세 화면, 평형 임베디드 조회 결과, 카드 표시
  - 원격에 공개 현장이 0건이라 확인할 수 없었어요.
  - 마이그레이션 전이라 단지배치도, 입지 이미지, 타입별 평면도·가격 컬럼도 아직 원격에 없어요.
- 고객 접수 INSERT, 관리자 로그인과 접수함 조회·상태 변경, 권한 없는 로그인 사용자의 연락처 차단, Storage 업로드, SMS 알림 기록

### 남은 항목 (별도 지시 필요)
1. `supabase/migrations/20261130_njs_details_notifications.sql` 원격 적용
2. 운영 관리자 계정 생성과 `njs_admins` 등록
3. 위 1~2 이후 원격 검증
   - 관리자로 테스트 현장 등록(비공개 가능) → 상세·폼 확인
   - 다른 브라우저에서 테스트 접수 → 관리자 조회·상태 변경
   - 권한 없는 계정의 접수 조회 차단
   - 테스트 데이터 정리
4. (선택) `supabase/njs-legacy-import.sql`로 기존 현장 3곳 이전
5. SMS 업체 확정 → Edge Function 배포, 테스트 모드로 검증
6. Vercel env 설정 후 배포 (키 없이 푸시하면 홈이 '연결 설정' 안내로 바뀜)

---

## 2026-11-30 · 모바일 웹·Studio 통합 구현 2차 (Claude Code)

기준 문서: "내집쇼츠 모바일 웹 · 관리자 Studio 통합 구현 지시서". 운영 데이터 등록, 실문자 발송, 배포, 원격 DB 변경은 하지 않았어요. 커밋도 하지 않았어요.

### 시작 상태와 보존한 것
- 1차 프로토타입(커밋 `bcd69e7`) 위에 Codex의 미커밋 변경이 있었어요: 블로그 주소(`blogUrl`)와 `src/lib/url.ts`, 배너 로고(`public/images/naejipshorts-hero-logo.png`), 홈 지역 선택, `supabase/naejipshorts-bootstrap.sql`.
- 보존: `url.ts`(그대로 사용), 로고 원본(그대로 두고 480px 사본 `naejipshorts-hero-logo-480.png`를 만들어 사용), bootstrap SQL(수정 안 함), 배너 디자인 방향.
- 지시서에 따라 바꾼 것: 블로그 주소가 있는 카드가 블로그로 바로 열리던 동작 → 항상 내부 상세로 열고, 상세 하단에 블로그 버튼을 둠. 지역 드롭다운 → 한 줄 탭.

### 결정한 것
- **데이터 계층**: `Backend` 인터페이스 하나에 Supabase 구현과 데모 구현을 둠. 키(`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`)가 있으면 Supabase, 없으면 `npm run dev`에서만 데모, 운영 빌드는 오류 안내만 표시(예시 데이터가 운영에 나가지 않게).
- **라우팅**: 해시 → History API. 관리자 주소가 `/admin`이어야 해서 바꿈. `vercel.json`에 rewrite 추가.
- **평형 타입**: `njs_site_types`에 면적·평면도·설명·타입별 분양가 컬럼을 더해 한 번 등록한 타입을 상세 평면도·분양가·폼에서 함께 씀. 기존 `njs_sites.floor_plans`는 쓰지 않지만 지우지 않음.
- **삭제 규칙**: 접수 이력이 있으면 현장은 삭제 대신 비공개 전환을 제안하고, 타입은 저장할 때 자동으로 비활성 처리. 확인은 `njs_requests` 조회로 함.
- **빈 섹션**: 상세의 5개 섹션 중 내용이 전혀 없는 섹션은 통째로 숨김. 사업개요가 비면 첫 번째로 있는 섹션을 펼침.
- **홈 '추천 분양 현장'**: 전국 탭은 공개 현장 전체를 노출 순서대로 보여줌. 기존 `featured` 컬럼은 UI에서 쓰지 않음.
- **새 현장**은 `sort_order = 0`으로 저장돼 목록 맨 위에 와요.
- **확인되지 않은 채널**: 블로그 홈 주소와 업무용 문자번호는 env(`VITE_NJS_BLOG_HOME_URL`, `VITE_NJS_SMS_NUMBER`)로만 받고, 비어 있으면 아이콘과 하단 '문자 문의'를 비활성으로 표시. 쇼츠·인스타는 이전 사이트의 확인된 주소를, 전화는 1800-6988을 사용.
- **SMS 알림**: `njs_requests`에 방문예약이 INSERT되면 트리거가 `njs_notifications`에 한 줄(unique)을 만들고, Edge Function이 원자적으로 꺼내(`njs_claim_notifications`) 보내고 결과를 기록함. 본문에는 고객 정보가 없음. 실패한 알림은 최대 3회까지 재시도하고, 'sending'에 멈춘 알림은 중복 발송을 막으려고 자동 재시도하지 않음. 발송 업체는 미정이라 `NJS_SMS_PROVIDER=test`(로그만 남김)만 구현함.

### 제거한 것
- 카카오톡: 하단 상담 버튼, 설정 항목(`kakaoChannelUrl`), 예시 채널 주소, 초안 스키마의 `kakao_channel_url`.
- 1차 프로토타입의 검색창·분양 유형 필터(`SiteFilter.tsx`), 전체 목록(`SiteList.tsx`), localStorage 저장소(`repository.ts`, `seed.ts`), `ConsultBar.tsx`, `pages/studio/*`, 공개 메뉴의 Studio 링크.
- 구글 시트 CSV 연동: `C:\ai`에는 이미 코드가 없었음(이전 사이트에만 있었음). 시트의 확인된 3개 현장은 `supabase/njs-legacy-import.sql`로 한 번 옮길 수 있게 정리함. 원본 시트는 건드리지 않음.

### 변경한 파일
- 신규
  - 앱 공통: `src/config.ts`, `src/vite-env.d.ts`, `.env.example`
  - 데이터: `src/data/backend.ts`, `supabaseBackend.ts`, `demoBackend.ts`, `demoSeed.ts`, `index.ts`
  - 유틸: `src/lib/kst.ts`, `src/lib/phone.ts`
  - 고객 화면: `src/pages/RequestForm.tsx`, `src/components/Channels.tsx`, `src/components/Lightbox.tsx`
  - 관리자: `src/pages/admin/AdminApp.tsx`, `AdminLayout.tsx`, `AdminSites.tsx`, `AdminSiteEdit.tsx`, `AdminRequests.tsx`
  - Supabase: `supabase/migrations/20261130_njs_details_notifications.sql`, `supabase/njs-legacy-import.sql`, `supabase/functions/njs-visit-sms/core.ts`, `index.ts`
  - 테스트·자산: `scripts/test-sms-flow.ts`, `public/images/naejipshorts-hero-logo-480.png`, `public/images/siteplan-sample.svg`
- 수정: `src/App.tsx`, `router.ts`, `types.ts`, `styles.css`, `pages/Home.tsx`, `pages/SiteDetail.tsx`, `components/Header.tsx`, `Icon.tsx`, `Shorts.tsx`, `SiteCards.tsx`, `data/useData.ts`, `lib/image.ts`, `package.json`(+`@supabase/supabase-js`, `test:sms`), `package-lock.json`, `vercel.json`, `supabase/schema.sql`(폐기 표시, 카카오 컬럼 제거), `README.md`
- 삭제: `src/components/ConsultBar.tsx`, `SiteFilter.tsx`, `src/data/repository.ts`, `seed.ts`, `src/pages/SiteList.tsx`, `src/pages/studio/StudioList.tsx`, `StudioEdit.tsx`

### 로컬 실행
```bash
cd C:\ai
npm install
npm run dev        # http://localhost:5173  (키가 없으면 데모 모드)
npm run test:sms   # SMS 알림 흐름 테스트
npm run build
```
- 데모 관리자: `/admin`에서 `admin@demo.test` / `demo1234`, 권한 없는 계정 `user@demo.test` / `demo1234`. 데모 데이터를 처음으로 되돌리려면 브라우저 localStorage의 `naejipshorts:demo:v2`를 지워요.
- 데모 폼에서 이름에 `오류테스트`를 넣으면 접수 실패를 흉내 내요(오류 시 입력값 보존 확인용).
- 실제 Supabase로 열려면 `.env.example` → `.env.local`로 복사하고 publishable key를 넣어요.

### 검증한 것 (데모 모드, 내장 브라우저에서 직접 클릭)
- `npm run build` 통과, `npm run test:sms` 6개 통과.
- 390px 홈: 상단바 44px, 로고 152px(잘림 없음), 채널 띠 56px·아이콘 20px·칸 높이 55px, 지역 탭 44px, 카드 358×92·사진 82×64·좌우 여백 16px, 가로 넘침 없음. 전국/인천/서울/경기/그외 탭마다 목록이 맞고 비공개 현장은 숨겨짐. 가격 비공개 현장은 카드에 가격과 구분점이 없음.
- 320px: 홈·상세·폼·Studio 목록·수정·접수함 모두 가로 넘침 없음. 긴 현장명은 두 줄로 잘림.
- 상세
  - 블로그 있음 + 쇼츠 3개: 가로 스크롤, 블로그 버튼이 하단 고정 버튼에 가리지 않음.
  - 쇼츠 1개: 세로 썸네일 한 장.
  - 쇼츠 0개: 제목·빈 영역 없음.
  - 가격 비공개: 분양가 섹션 숨김.
  - 내용 없는 현장: 섹션 없이 머리말만 표시.
  - 그 밖에: 사업개요만 처음 펼쳐짐, 빈 항목은 표에 없음, 평면도 칩 전환과 면적·설명, 단지배치도 확대 열고 닫기, 타입별 가격이 없는 타입은 빠짐.
- 폼: 상세에서 고른 타입(84A)이 폼에 미리 선택됨, 미정 선택, 빈 제출 시 오류 5개, 전송 중 버튼 비활성, 실패 시 입력값 유지, 성공 시 '요청 접수' 완료 화면. 희망 14:00 KST가 `05:00Z`로 저장됨. 방문 문의는 알림을 만들지 않고 방문예약만 알림 1건이 생김.
- Studio
  - 접근 권한: 비로그인과 권한 없는 계정은 화면과 데이터 호출이 모두 막힘.
  - 현장 등록: 빈 저장 시 필수 오류, 같은 타입 이름 중복 차단(대소문자 무시), 사진 업로드, 저장 후 홈 '인천' 탭·상세·폼에 같은 타입 목록이 반영됨.
  - 평형 타입: 접수 이력이 있는 타입을 지우면 비활성이 되고, 비활성 타입은 고객 폼에서 빠짐.
  - 현장 목록: 메뉴로 순서 변경. 이력 있는 현장을 삭제하면 비공개 전환을 제안하고, 이력 없는 현장은 삭제됨.
  - 접수함: 새 요청 수, 현장·종류·상태 필터, 상세(타입·이름·연락처·희망 일시·내용·SMS 상태), 상태 변경. '예약 확정'은 방문예약에만 있음.
- 운영 빌드를 키 없이 미리보기: 홈은 데모 데이터 없이 연결 안내만, `/admin`은 설정 누락 안내만 보임.

### 검증하지 못한 것
- **실제 Supabase 연결 전체**: publishable key가 없어 원격 DB에 한 번도 연결하지 않았어요. 그래서 아래는 코드와 SQL만 작성된 상태예요.
  - 다른 브라우저 간 접수·조회
  - 실제 RLS(비로그인·권한 없는 사용자가 연락처를 못 읽는지)
  - Storage 업로드
  - 임베디드 조회(`njs_site_types` 필터)
- **마이그레이션 SQL 실행**: 로컬에 Postgres가 없어 문법 실행 검증을 못 했어요.
- **SMS**: Edge Function은 미배포예요. 테스트는 SQL 규칙을 옮긴 메모리 모델로 `core.ts` 로직만 확인했어요.
- **실기기**: 실제 휴대폰, iOS Safari, 실제 YouTube 재생은 확인하지 못했어요.

### 원격(관리자앱 프로젝트)에 적용할 것 — 순서대로
1. `supabase/migrations/20261130_njs_details_notifications.sql` 검토 후 SQL Editor에서 1회 실행. njs_* 객체와 `njs-site-images` 버킷·정책만 만들어요. 기존 방문예약 앱 테이블과 인증 설정은 건드리지 않아요.
2. (선택) `supabase/njs-legacy-import.sql` 1회 실행 → 기존 3개 현장이 비공개 초안으로 들어감. Studio에서 사진·가격을 채운 뒤 공개.
3. 운영 관리자 계정 발급: Authentication → Users에서 실제 관리자 이메일로 사용자 생성 → `insert into public.njs_admins (user_id) values ('<UUID>');`
4. SMS (발송 업체·발신번호·관리자 수신번호 확정 후)
   - Edge Function `njs-visit-sms` 배포
   - Secrets 설정: `NJS_WEBHOOK_SECRET`, `NJS_ADMIN_SMS_TO`, `NJS_SMS_PROVIDER`, 업체 자격 증명
   - Database Webhook 연결: `njs_notifications` INSERT → 함수 POST, 헤더 `x-njs-webhook-secret`
   - 업체 발송 코드를 `index.ts`의 `senderFromEnv()`에 추가
   - 처음에는 `NJS_SMS_PROVIDER=test`로 흐름만 검증

### 운영에 필요한 설정
- Vercel 환경변수
  - 필수: `VITE_SUPABASE_URL=https://rqlvyeuctwnmqtesmjpj.supabase.co`, `VITE_SUPABASE_PUBLISHABLE_KEY`
  - 확정 후: `VITE_NJS_BLOG_HOME_URL`, `VITE_NJS_SMS_NUMBER`
  - DB 비밀번호, service-role 키, SMS 비밀키는 프런트 env에 넣지 않아요.
- **주의**: 지금 main(`bcd69e7`)은 1차 프로토타입이에요. 이번 변경을 푸시하면 Vercel이 바로 배포하고, 키가 없으면 내집쇼츠.kr 홈이 "연결 설정이 끝나지 않았어요"로 보여요. 마이그레이션 적용, 관리자 계정 발급, Vercel env 설정을 끝낸 뒤에 푸시하세요.
- 개인정보 동의 문구(수집 항목·목적·보유 기간)는 임시 문구예요. 운영자가 확인해야 해요.

### 남은 작업
1. 위 원격 적용 1~3과 publishable key 연결 후 실제 검증
   - 다른 브라우저 접수 → 관리자 조회와 상태 변경
   - 비로그인과 권한 없는 계정으로 `njs_requests` 조회가 차단되는지
   - 이미지 업로드
2. SMS 업체 선택과 Edge Function 배포, 테스트 환경 검증 (운영 문자 발송은 별도 지시 후)
3. 블로그 홈 주소와 업무용 문자번호 확정 → env 설정
4. 실제 현장 데이터 등록 (별도 지시 후)
5. 선택
   - 이미지 교체·삭제 시 Storage의 옛 파일 정리
   - 접수함 실시간 갱신 (지금은 새로고침 버튼)
   - OG 태그·공유 미리보기
   - 개인정보 처리방침 페이지

---

## 2026-11-30 · 모바일 프로토타입 1차 (Claude Code)

### 시작 상태
- `C:\ai`는 빈 폴더였음. README·작업 지침·기존 코드·Git 저장소 없음. 보존할 기존 작업 없음.
- 디자인 레퍼런스 `naejipshorts-mobile-mockup.png`를 Codex 생성 이미지 폴더에서 복사함.

### 결정한 것
- **스택**: Vite 5 + React 18 + TypeScript. 기존 스택이 없어서 선택함. 의존성은 react/react-dom뿐.
- **라우팅**: 해시 라우터(`src/router.ts`). 아무 정적 호스팅에서나 서버 설정 없이 동작함. 실서비스에서 SEO가 중요해지면 Next.js 등으로 옮기는 것을 검토.
- **데이터 계층**: UI는 `SiteRepository` 인터페이스(`src/data/repository.ts`)만 사용함. 지금은 `localStorageRepository`이고, Supabase 구현을 같은 인터페이스로 만들어 `repo` 한 줄만 바꾸면 되게 설계함.
- **방문예약 수신번호**는 공개 페이지에 노출하지 않음. 스키마 초안에서는 별도 테이블 `site_private`로 분리함.
- **메인 노출 순서**(`sortOrder`)는 추천 현장·쇼츠 순서에 적용함. '최신 분양 현장'은 등록일(`createdAt`) 기준임.
- **샘플 이미지**: 시안 이미지에서 잘라낸 사진 3장과 SVG로 생성한 스카이라인 4장·평면도 4장(`public/images/`).

### 변경한 파일 (모두 신규)
- 설정: `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `.claude/launch.json`
- 소스: `src/main.tsx`, `src/App.tsx`, `src/router.ts`, `src/types.ts`, `src/styles.css`
  - `src/data/` repository.ts, seed.ts, useData.ts
  - `src/components/` Header.tsx, ConsultBar.tsx, Shorts.tsx, SiteCards.tsx, SiteFilter.tsx, Feedback.tsx, Icon.tsx
  - `src/pages/` Home.tsx, SiteList.tsx, SiteDetail.tsx, studio/StudioList.tsx, studio/StudioEdit.tsx
  - `src/lib/image.ts`
- 자산: `public/images/*`, `naejipshorts-mobile-mockup.png`
- 문서: `README.md`, `HANDOFF.md`, `supabase/schema.sql`(초안, 미적용)

### 로컬 실행
```bash
cd C:\ai
npm install
npm run dev   # http://localhost:5173
```
Studio는 `http://localhost:5173/#/studio`에서 열리고, 공개 홈 메뉴(≡) → "내집쇼츠 Studio"로도 갈 수 있음. 데이터를 처음 상태로 되돌리려면 Studio 하단 "샘플 데이터로 초기화"를 누름.

### 검증한 동작 (375×812 모바일 뷰포트, 브라우저에서 직접 클릭)
- `npm run build` 통과 (타입 검사 포함). 가로 스크롤 넘침 없음.
- 홈: 로고·유튜브·인스타그램 링크, 히어로, 검색('김포' → 1건), 분양 유형 필터('민간임대' → 1건), 초기화, 추천 현장 가로 스크롤, 분양 쇼츠 썸네일, 최신 현장, 하단 전화·카카오톡 상담 고정.
- 비공개 현장(송도)은 홈·목록·상세에 나오지 않음.
- 홈 → 현장 상세: 사업개요·입지환경·평면도(타입 탭)·분양가·혜택 아코디언, 쇼츠, 하단 상담 바(현장별 상담 번호 사용).
- 쇼츠 썸네일 → 재생 모달 열림, Esc로 닫힘. 샘플 URL은 가짜 영상 ID라 플레이어 화면은 검게 나옴.
- Studio 목록: 공개/비공개·추천 배지, ⋮ 메뉴(위로/아래로 이동, 공개 전환, 추천 지정, 공개 페이지 보기, 삭제), 손잡이 드래그로 순서 변경 후 저장, 아래쪽 카드는 메뉴가 위로 열림.
- Studio 수정: 송도의 분양가 수정 + 공개 전환 → 저장 → 목록 반영 → 공개 상세에서 바뀐 분양가 확인.
- Studio 추가: 빈 폼 저장 시 필수 항목 5개 오류 표시. 입력하고 이미지를 업로드(1600px PNG → 1280px JPEG data URL로 축소)한 뒤 저장 → 목록 끝에 추가되고 홈 추천·최신 목록 맨 위에 노출됨.
- Studio 삭제: 수정 화면 "현장 삭제" → 확인 대화상자 → 삭제 후 목록으로 이동.

검증하지 않은 것: 실제 휴대폰 기기, iOS Safari, 실제 YouTube 영상 재생, 대용량 이미지 여러 장을 올릴 때의 localStorage 용량 한계(약 5MB).

### 실제 서비스 연결을 위해 남은 작업
1. **Supabase 프로젝트 생성**, `supabase/schema.sql` 검토 후 적용, Storage 버킷 `site-images` 생성.
2. **`supabaseRepository` 구현** (`@supabase/supabase-js`): `SiteRepository` 메서드를 테이블 쿼리로 바꾸고, `visitPhone`은 `site_private`에서 읽고 씀. `reorderSites`는 여러 행 update(또는 RPC)로 처리. 환경 변수 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
3. **이미지 업로드를 Storage로**: `src/lib/image.ts`의 data URL 방식을 Storage 업로드 + 공개 URL 저장으로 교체. 평면도 PDF 지원 여부 결정(현재는 이미지만).
4. **관리자 인증**: Supabase Auth(이메일 매직링크 또는 비밀번호) + `admins` 테이블. `#/studio*` 진입 시 로그인 가드. Studio를 `studio.도메인`으로 분리할지는 배포 단계에서 결정.
5. **사이트 설정 편집 화면**: SNS 링크, 카카오톡 채널 URL, 기본 상담 번호(현재 `seed.ts`의 `seedSettings` 고정값).
6. **방문예약 기능**: 시안에는 '방문예약 수신번호'만 있고 공개 화면의 예약 폼은 없음. 폼과 SMS·알림톡 발송(예: Supabase Edge Function + 발송 업체)이 필요한지 결정. 이번 작업에서는 발송 기능을 만들지 않음.
7. **실데이터 확인**: 샘플 주소·가격·연락처·도메인·쇼츠 URL은 모두 예시라 실제 값으로 교체해야 함.
8. **배포**: 정적 호스팅(Vercel/Netlify/Cloudflare Pages 등). 해시 라우팅이라 rewrite 설정은 필요 없음.
9. 선택: SEO·공유 미리보기(OG 태그)가 중요하면 SSR 프레임워크로 이전 검토, 주소 검색 API(카카오 우편번호) 연동, 수정 중 이탈 경고.

### 참고
- Git 저장소가 아님. 버전 관리를 시작하려면 `git init` 후 첫 커밋을 권장함.
- 개발 서버 실행 설정은 `.claude/launch.json`(이름 `naejipshorts`, 포트 5173)에 있음.
