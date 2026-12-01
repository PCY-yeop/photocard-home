# 내집쇼츠 작업 기록 (HANDOFF)

다음 작업자(Codex 등)가 이어받을 수 있게 작업 내용을 남깁니다. 최신 항목을 위에 추가하세요.

---

## 2026-12-01 · 20261202 마이그레이션 적용 준비 (Claude Code)

운영 DB에는 아직 적용하지 않았어요. 적용은 사용자가 관리자앱 프로젝트 SQL Editor에서 실행해요. Claude Code에는 운영 DB에 SQL을 실행할 권한이 없어요.

### 준비한 파일
| 순서 | 파일 | 내용 | DB 변경 |
| --- | --- | --- | --- |
| 1 | `supabase/njs-20261202-preflight.sql` | 적용 전 점검 16항목 (이미 적용됐는지, 선행 조건 20261130이 있는지). 결과 표 `ok`가 모두 true여야 해요 | 없음 (`begin read only`) |
| 2 | `supabase/migrations/20261202_njs_soft_delete_push.sql` | 접수 삭제(복구 가능) + 알림 꺼내기 조건 + 푸시 구독 테이블 | **있음** (한 트랜잭션) |
| 3 | `supabase/njs-20261202-verify.sql` | 적용 후 확인 13항목 | 없음 (`begin read only`) |
| 비상 | `supabase/njs-20261202-rollback.sql` | 되돌리기. 삭제 표시와 푸시 구독이 사라지고 접수는 남아요 | 있음 (문제 있을 때만) |

- `scripts/dryrun-20261202.mjs` (`npm run dryrun:20261202`)
  - 운영과 같은 조건(bootstrap + 20261130, 20261201 없음)의 로컬 Postgres에서 다음 순서를 그대로 실행해요: 점검 → 적용 → 확인 → 두 번 실행 → 되돌리기 → 다시 적용.
  - 결과
    - 적용 전 점검 16/16 ok
    - 적용 후 확인 13/13 ok
    - 두 번 실행하면 'column "deleted_at" … already exists'로 전체 취소(데이터 변화 없음)
    - 적용 후 다시 점검하면 8개 항목이 '이미 적용됨'으로 표시됨
    - 되돌린 뒤 점검 16/16 ok
    - 다시 적용 후 확인 13/13 ok → **ALL GOOD**
- `scripts/check-remote-20261202.mjs` (`npm run check:remote`)
  - 운영 API를 방문자 키로 **GET만** 해서 확인해요.
  - 2026-12-01 적용 전 결과
    - 공개 뷰 2개 200
    - `njs_sites`·`njs_requests`·`njs_notifications` 401
    - `deleted_at` 400 (열 없음)
    - `njs_push_subscriptions` 404 (테이블 없음)
    - → '미적용'

### 적용 절차 (사용자)
1. Supabase 대시보드 → 관리자앱 프로젝트 → SQL Editor
2. `njs-20261202-preflight.sql` 전체를 붙여넣고 실행 → 첫 결과 표의 `ok`가 **모두 true**인지 확인
   - 마지막 '참고: 20261201 미적용' 행도 true가 정상이에요.
   - false가 있으면 멈추고 그 행을 알려 주세요.
3. `migrations/20261202_njs_soft_delete_push.sql` 전체를 붙여넣고 **한 번만** 실행 → 'Success. No rows returned'
4. `njs-20261202-verify.sql` 실행 → `ok`가 **모두 true**인지 확인
5. Claude Code에 "적용했어"라고 알려 주면 이어서 확인해요.
   - `npm run check:remote`: 푸시 구독 401, `deleted_at` 401, '적용됨'
   - 운영 Studio 접수 상세에서 '접수 삭제' 버튼이 켜지는지(재배포 불필요)
   - 실제 삭제는 사용자 확인 후 테스트 접수 1건으로만

### 적용 후에도 남는 것
- 웹 푸시는 이 마이그레이션만으로는 켜지지 않아요. 아래 '웹 푸시를 켜려면' 2~6단계(VAPID 키, Edge Function, Webhook, `VITE_NJS_VAPID_PUBLIC_KEY`)가 더 필요해요.
- 적용 뒤 새 방문예약 알림은 대기열에 쌓이지만, 푸시 함수가 없으니 보내지지 않아요. 하루가 지나면 꺼내기 대상에서 빠져서, 나중에 푸시를 켜도 예전 알림이 한꺼번에 오지 않아요.

---

## 2026-11-30 · 지시 1~12 반영: 로그아웃·PWA/푸시·접수함 정리·접수 상세·삭제·홈 문구·블로그/문자·영상 (Claude Code)

운영 DB 마이그레이션 적용, 실제 접수 삭제, 실문자·실푸시 발송은 하지 않았어요.

### 배포 정보
- 커밋: **`9e050d9`** (GitHub PCY-yeop/photocard-home main). 함께 올라간 직전 로컬 커밋 `60383e1`은 HANDOFF만 바꿨어요.
- Vercel Production: **Ready** — https://vercel.com/ziproad/photocard-home/95M5W7qHVQbkMhHV2mgjnaZasncr
- 운영 번들 `assets/index-Ba_68awB.js` (로컬 빌드와 같음)

### 운영(내집쇼츠.kr)에서 확인한 것
- **파일 응답**
  - `/`, `/admin` 200 (HTML)
  - `/studio.webmanifest` 200 `application/manifest+json`
  - `/studio-sw.js` 200 `application/javascript`
  - `/icons/studio-192.png` 200
- **고객 홈 (390px)**
  - 제목 '분양 현장', 채널 4개(쇼츠·인스타·블로그·문자) 같은 폭 98px.
  - 블로그 `https://blog.naver.com/myshorts`, 문자 `sms:01022844859`, 하단 '문자 문의'도 `sms:01022844859`, 전화 `tel:18006988`.
  - 고객 페이지에는 매니페스트 없음.
  - 아르크스 김포하늘채 상세: 영상이 없어 영상 영역 없음. 블로그 버튼은 현장 글 주소 그대로.
- **관리자 (gi4859 로그인 상태)**
  - 매니페스트 `/studio.webmanifest`. **서비스 워커가 `/admin` 범위로 등록·활성화(activated)**됐어요. 내장 브라우저의 localhost에서는 실패했지만 운영 HTTPS에서는 정상이에요.
  - 접수함 상단 '새로고침'만, 필터 없음.
  - 접수 상세: [전화하기][문자 보내기][복사하기][종료됨(비활성)][접수 삭제(비활성)].
    - '접수 삭제는 DB 변경(20261202 마이그레이션)을 적용한 뒤 사용할 수 있어요' 안내가 나와요.
    - 'SMS 알림' 줄 없음. 전화·문자 링크는 고객 번호.
  - '앱 설치 · 알림' 창: 설치 안내, 알림은 '알림 서버 설정 … 아직 켤 수 없어요'(비활성).
  - 운영에서는 버튼을 누르지 않았어요(전화·문자·복사·종료·삭제 없음).
- 운영 접수함에는 종료된 테스트 접수 2건이 있어요(이전 테스트와 사용자 확인분).

### 아직 활성화하지 않은 기능
- **접수 삭제**: `20261202_njs_soft_delete_push.sql` 적용 전이라 버튼이 비활성이에요. 적용하면 자동으로 켜져요(재배포 불필요).
- **웹 푸시 알림**: 마이그레이션, VAPID 키, Edge Function 배포, Webhook, Vercel `VITE_NJS_VAPID_PUBLIC_KEY`가 모두 필요해요. 그전까지 '알림 받기'는 비활성이에요.
- **PWA 설치**: 매니페스트와 서비스 워커는 운영에서 동작해요. 실제 휴대폰 홈 화면 설치와 실기기 알림 수신은 확인하지 못했어요(사용자 기기 필요).
- **직접 추가**: 지시에 따라 제거했어요. `20261201`은 적용하지 않아요.

### 반영 내용 (번호 = 지시 번호)
1. **로그아웃 → 고객 홈**
   - Supabase 로그아웃이 끝난 뒤 `/`로 이동해요(`AdminLayout.tsx`의 `signOutToHome`). 권한 없음 화면의 로그아웃도 같아요.
   - 뒤로가기로 `/admin/...`에 돌아가면 로그인 화면만 나오고 접수 정보는 보이지 않아요.
2. **Studio PWA와 웹 푸시**
   - **설치**
     - `public/studio.webmanifest`: `start_url`·`scope`가 `/admin`, standalone, 아이콘은 기존 원형 로고(이전 사이트 `img/logo-circle.png`)로 만든 `public/icons/studio-192.png`, `studio-512.png`, `studio-apple-180.png`.
     - 매니페스트, 아이콘, 서비스 워커(`public/studio-sw.js`, scope `/admin`)는 **관리자 페이지에서만** 붙여요(`src/lib/pwa.ts`, `App.tsx`). 고객 페이지에는 없어요.
   - **설정 화면**: 관리자 상단의 종 아이콘 → '앱 설치 · 알림' 창(`AppSettings.tsx`). 관리자 화면에만 있어요.
     - 설치 버튼(Chrome 설치 이벤트가 있을 때), iPhone 안내('공유 → 홈 화면에 추가'), 일반 안내.
     - '알림 받기'를 누를 때만 알림 권한을 요청해요. 기기별로 켜고 끌 수 있어요.
     - iPhone은 설치한 앱에서만 알림을 켤 수 있게 안내해요.
   - **푸시 발송**
     - Edge Function `supabase/functions/njs-admin-push/`(미배포)가 대기열(`njs_notifications`)에서 알림을 꺼내 등록된 관리자 기기마다 보내요.
     - 내용은 제목 '내집쇼츠 Studio', 본문 '새 방문예약이 접수됐어요'뿐이에요. 고객 이름·연락처·문의 내용은 넣지 않아요.
     - 알림을 누르면 `/admin/requests`가 열려요.
     - 만료된 구독(404/410)은 자동으로 지워요.
   - 접수함 자동 갱신(20초, 탭 복귀 시)은 그대로예요.
3. **접수함 상단**
   - 제목 옆에는 '새로고침'만 남겼어요. '직접 추가' 버튼과 `AdminRequestNew.tsx`는 삭제했어요.
   - `/admin/requests/new`로 직접 들어가면 폼 없이 `/admin/requests`로 이동해요.
   - '전체 현장 / 종류 / 상태' 필터와 그 여백을 없앴어요. 최신순 목록, 새 요청 건수, 자동 갱신은 그대로예요.
   - `20261201_njs_manual_requests.sql`은 운영에 적용하지 않아요(파일만 보관).
4. **'+ 현장 추가' 버튼**: '새로고침'과 같은 공통 스타일 `.btn-sm`에 남색 변형 `.btn-sm.btn-navy`를 씌웠어요. 높이 34px, 글자 13px, 좌우 여백 10px, 폭은 문구에 맞춰요.
5. **접수 상세 버튼**
   - 상태 버튼 줄을 3단으로 바꿨어요: [전화하기][문자 보내기] / [복사하기][종료] / [접수 삭제](전체 폭, 빨간 글자·테두리).
   - 전화는 `tel:`, 문자는 고객 번호가 들어간 `sms:`예요. 자동 발송은 없어요.
   - 복사 형식: '현장 / 방문일시(한국 시간, 연도 포함) / 이름 / 연락처 / 문의내용', 없는 값은 '미입력'. 성공하면 '접수 정보를 복사했어요', 실패하면 선택된 텍스트 칸이 나와요.
   - '종료'만 상태를 바꿔요. 이미 종료면 '종료됨'으로 비활성. 전화·문자·복사는 상태를 바꾸지 않아요.
   - 상세에서 'SMS 알림' 줄을 뺐어요.
6. **접수 삭제** (복구 가능)
   - 확인창 제목 '접수 삭제', 문구 '이 접수를 삭제할까요?', 버튼 [취소][삭제].
   - 성공하면 목록으로 이동하고 목록과 건수가 갱신돼요. 실패하면 상세에 남고 오류를 보여줘요.
   - 삭제된 접수는 목록, 상세, 새 요청 건수에서 빠져요. 화면에서 걸러서, 마이그레이션 전후 모두 동작해요.
   - **DB 변경이 필요해요** → `supabase/migrations/20261202_njs_soft_delete_push.sql` (미적용).
     - 적용 전에는 **'접수 삭제' 버튼이 비활성**이고, '삭제 기능은 DB 변경 적용 후 사용할 수 있어요' 안내가 나와요. 행에 `deleted_at` 열이 있는지로 판단해요.
9. **홈 제목**: '추천 분양 현장' → '분양 현장'. 지역 탭이면 'OO 분양 현장'이에요. PC와 모바일 같아요.
10. **블로그 링크**: 채널 띠의 '블로그'를 `https://blog.naver.com/myshorts`로 연결했어요.
    - 확정값이라 `src/config.ts` 기본값으로 넣었어요. 그래서 **Vercel에 `VITE_NJS_BLOG_HOME_URL`을 등록하지 않아도 돼요**. 등록하면 그 값이 우선해요.
    - 현장 상세의 블로그 버튼은 현장별 글 주소를 그대로 써요.
11. **문자 링크**
    - 채널 띠 순서는 쇼츠 / 인스타 / 블로그 / 문자, 한 줄에 같은 폭이에요.
    - '문자'와 홈 하단 '문자 문의', PC 상단 '문자 문의'는 `sms:01022844859`로 연결돼요. `config.ts` 기본값 010-2284-4859라서 **Vercel 등록은 필요 없어요**.
    - 관리자 '문자 보내기'는 각 고객 번호로 연결돼요.
12. **영상**
    - '현장 쇼츠' → **'현장 영상'**, 관리자 카드도 '현장 영상'이고 입력 칸은 '유튜브 영상 URL'이에요.
    - 쇼츠(`/shorts/`)는 세로, 일반 영상(`watch?v=`, `youtu.be`, `embed`, `live`, m.·music. 도메인)은 가로 썸네일과 가로 재생 창이에요.
    - 누른 영상만 재생돼요. 영상이 없으면 제목과 영역이 숨겨져요. 기존 쇼츠도 그대로 재생돼요.
    - 홈 '쇼츠' 버튼은 내집쇼츠 채널 그대로예요.

### 새 마이그레이션 `20261202_njs_soft_delete_push.sql` (미적용, 단독 적용 가능)
- 20261201과 상관없이 적용돼요. 운영과 같은 조건(20261201 제외)에서 `npm run test:db:prod`로 검증했어요.
- **접수 삭제**
  - `njs_requests.deleted_at`, `deleted_by` 추가. `authenticated`에 `update (deleted_at)` 권한을 주지만, 기존 관리자 수정 정책이 관리자만 허용해요. `deleted_by`는 트리거가 채워요.
  - 삭제하면 그 접수의 미처리 알림을 '접수 삭제'로 취소해요.
  - 복구 SQL: `update public.njs_requests set deleted_at = null where id = '<접수 id>';`
- **알림 꺼내기 조건 강화** (`njs_claim_notifications` 교체): 삭제된 접수, 이미 처리된(new가 아닌) 접수, 하루 넘은 알림은 건너뛰어요. 푸시를 처음 켤 때 예전 테스트 접수 알림이 한꺼번에 가는 것도 막아요.
- **`njs_push_subscriptions`**: 관리자 본인 기기만 등록·수정·삭제해요(RLS). Edge Function은 `service_role`로 읽어요.

### 웹 푸시를 켜려면 (실제 값은 운영자가 준비)
1. `20261202_njs_soft_delete_push.sql` 적용 (사용자 확인 후)
2. VAPID 키 생성: `npx web-push generate-vapid-keys`
3. Edge Function `njs-admin-push` 배포. Secrets는 `NJS_WEBHOOK_SECRET`, `NJS_VAPID_PUBLIC_KEY`, `NJS_VAPID_PRIVATE_KEY`, `NJS_VAPID_SUBJECT`(mailto: 또는 사이트 주소). `SUPABASE_URL`과 `SUPABASE_SERVICE_ROLE_KEY`는 Supabase가 자동으로 넣어줘요.
4. Database Webhook: `njs_notifications` INSERT → `njs-admin-push`, 헤더 `x-njs-webhook-secret`
5. Vercel Production 환경변수 `VITE_NJS_VAPID_PUBLIC_KEY` = 위 공개키 → 재배포
6. 관리자 휴대폰에서 Studio 설치 → '앱 설치 · 알림' → '알림 받기' → 테스트 접수로 수신 확인 (사용자 확인 후)
- 예전 SMS 함수 `njs-visit-sms`는 쓰지 않아요(배포 안 함).

### 검증 결과 (로컬 데모: 390px 모바일, 1440px PC)
- **고객 홈**
  - 제목 '분양 현장', PC는 제목과 지역 탭이 한 줄.
  - 채널 4개가 순서대로 한 줄, 같은 폭(모바일 98px, PC 132px). 블로그 `https://blog.naver.com/myshorts`, 문자 `sms:01022844859`.
  - 모바일 하단 '문자 문의'와 PC 상단 '문자 문의'도 같은 링크예요.
  - 고객 페이지에는 매니페스트가 없어요.
- **영상**
  - 쇼츠 2개와 일반 영상 1개인 현장: 세로 150×267 두 개, 가로 279×157 하나.
  - 일반 영상만 있는 현장: 가로 358×201 한 장. 재생 창 `is-horizontal` 334×188, `embed/<id>`.
  - 쇼츠 재생 창: `is-vertical` 334×591.
  - 영상이 없는 현장: 제목과 영역 없음. '현장 쇼츠' 문구는 더 이상 나오지 않아요.
- **관리자**
  - '+ 현장 추가'와 '새로고침'이 모두 34px, 13px, 좌우 10px.
  - 접수함 상단 버튼은 '새로고침'만, 필터 없음. `/admin/requests/new` → `/admin/requests`, 폼 없음.
  - 상세 버튼: 모바일 175×48 두 줄 + 358×48, PC 374×48 두 줄 + 756×48. 전화 `tel:01011112222`, 문자 `sms:01011112222`.
  - 복사
    - 실제 클릭: '접수 정보를 복사했어요' 안내가 뜨고 OS 클립보드에 쓰기가 일어났어요.
    - 클립보드가 막힌 경우: 선택된 텍스트 칸에 '현장: … / 방문일시: … / 이름: … / 연락처: … / 문의내용: …'.
    - 복사 후 상태는 '미처리' 그대로.
  - 종료: '종료' 배지와 '종료됨' 버튼, 목록에 남음.
  - 삭제
    - 취소 → 변화 없음.
    - 삭제 → 목록으로 이동, '새 요청 0건 · 전체 1건', 탭 숫자 0. 데이터는 남고 `deletedAt`만 표시돼요. 삭제한 주소로 가면 '찾을 수 없어요'.
    - 실패(데모 전용 실패 이름) → 상세에 남고 오류 표시.
  - 로그아웃(PC·모바일): `/`로 이동, 매니페스트 제거. 뒤로가기 → '관리자 로그인'만 보이고 접수 정보 없음.
  - 설정 창: 설치 안내, '알림 서버 설정(VAPID 키, 알림 함수 배포)이 끝나지 않아 아직 켤 수 없어요'(알림 버튼 없음). 뒤로가기로 창만 닫힘.
- **서비스 워커**: 내장 브라우저에서는 등록이 '스크립트를 가져오는 중 알 수 없는 오류'로 실패했어요. 같은 파일을 일반 요청으로 받으면 정상이라 이 창의 제한으로 보고, 운영(HTTPS)에서 다시 확인해요. 실패해도 화면에는 영향이 없어요.
- **테스트**: `npm run build` 통과, `test:sms` 6개, `test:push` 5개, `test:db` 21개(모든 마이그레이션), `test:db:prod` 18개(운영 조건) 통과.
  - 새 DB 테스트: 관리자 복구 가능 삭제, 삭제 시 알림 취소와 재전송 없음, 복구, 비로그인·권한 없는 사용자 삭제 불가, 관리자도 연락처 등 다른 열 수정 불가, 처리됐거나 하루 지난 알림 제외, 푸시 구독은 관리자 본인만.

### 변경 파일
- 신규
  - 앱: `src/lib/pwa.ts`, `src/pages/admin/AppSettings.tsx`
  - 공개 파일: `public/studio.webmanifest`, `public/studio-sw.js`, `public/icons/studio-192.png`, `studio-512.png`, `studio-apple-180.png`
  - Supabase: `supabase/migrations/20261202_njs_soft_delete_push.sql`, `supabase/functions/njs-admin-push/core.ts`, `index.ts`
  - 테스트: `scripts/test-push-flow.ts`
- 수정
  - 공통·고객: `src/config.ts`(블로그·문자 기본값, VAPID 공개키), `src/vite-env.d.ts`, `src/types.ts`, `src/App.tsx`, `src/pages/Home.tsx`, `src/pages/SiteDetail.tsx`, `src/components/Shorts.tsx`, `src/components/Icon.tsx`, `src/lib/kst.ts`, `src/styles.css`
  - 데이터: `src/data/backend.ts`, `supabaseBackend.ts`, `demoBackend.ts`, `demoSeed.ts`
  - 관리자: `src/pages/admin/AdminApp.tsx`, `AdminLayout.tsx`, `AdminRequests.tsx`, `AdminSites.tsx`, `AdminSiteEdit.tsx`
  - 기타: `scripts/test-db-policies.mjs`, `package.json`, `.env.example`, `README.md`
- 삭제: `src/pages/admin/AdminRequestNew.tsx`

---

## ▶ 재개 안내 (2026-11-30 보류 시점, 사용자가 약 1시간 뒤 이어서 진행)

### 지금 상태 한눈에
- **운영 사이트** 내집쇼츠.kr
  - GitHub main `035044b`가 Vercel Production에 배포돼 있어요.
  - Supabase 환경변수 설정 완료.
- **Supabase 마이그레이션**
  - 적용됨: bootstrap, `20261130_njs_details_notifications.sql`
  - **미적용**: `20261201_njs_manual_requests.sql` (접수함 '직접 추가'용)
- **관리자**: `gi4859` 로그인과 관리자 권한 확인 완료. 내장 브라우저 패널은 운영 `/admin/requests`에 로그인된 상태로 열려 있어요.
- **공개 현장 1곳**: 아르크스 김포하늘채 (id `e5696748-2b66-45f6-8a87-ac0c57b3dc7b`)
  - 평형 8개, 사진(대표 사진, 평면도 8장, 단지배치도), 분양가 공개, 블로그 링크
- **관리자 알림 방식**: SMS가 아니라 **Studio 접수함 자동 갱신**(20초마다, 탭 복귀 시)으로 결정·반영했어요.
- **운영 테스트 접수**: 1건 확인 완료. 새로고침 없이 약 7초 뒤 접수함에 나타났고, 상태는 '종료'로 정리했어요.
- **로컬**
  - 커밋하지 않은 변경 없음. HANDOFF는 로컬 커밋까지만 했고 푸시하지 않았어요. 푸시하면 Vercel이 다시 배포하지만 화면 변화는 없어요.
  - 원본 이미지는 `C:\ai\site-assets\`에 있고 git에서 제외돼 있어요.
  - 개발 서버 `npm run dev`(5173, 원격 Supabase 연결)는 백그라운드에서 계속 실행 중일 수 있어요.

### 이어서 할 일 (우선순위)
1. **결정 대기**: 접수 상세의 'SMS 알림: 발송 대기' 줄 숨기기 (SMS를 쓰지 않으므로). 승인되면 `AdminRequests.tsx`의 SMS 알림 행을 지우고 배포해요.
2. **선택**: 홈 카드에 보이는 분양가 첫 줄을 짧게 바꾸기. 예: '2억 7천만원대부터 (조합원 분담금)'. Studio에서 해당 현장의 '분양가 안내' 첫 줄만 수정하면 돼요.
3. **사용자 확인 필요**: `20261201_njs_manual_requests.sql` 적용. 적용되면 접수함 '직접 추가'를 운영에서 검증해요.
4. **값 확정 후**: 블로그 홈 주소와 문자 수신번호를 Vercel 환경변수(`VITE_NJS_BLOG_HOME_URL`, `VITE_NJS_SMS_NUMBER`)에 넣고 재배포해요. 그러면 홈의 블로그·문자 버튼이 켜져요.
5. **알려진 제약**
   - PC 나란히 보기에서 저장하지 않은 수정은 다른 현장을 누르면 확인 없이 사라져요.
   - 768~1023px 화면은 모바일 배치로 보여요.
   - Storage에 연결되지 않은 업로드 파일이 남아 있을 수 있어요(정리 기능 없음).

### 작업 규칙 (사용자 지시)
- 운영 DB 쓰기(테스트 접수 등), 마이그레이션 적용, 실제 문자 발송은 **하기 전에 사용자에게 먼저 알리기**.
- 비밀번호 입력은 사용자가 직접 해요.
- 현장 정보는 사용자가 준 자료만 써요.

---

## 2026-11-30 · 접수함 자동 갱신 (Claude Code)

### 결정
- 사용자 결정: 관리자 알림은 **SMS가 아니라 Studio '예약·문의 접수함'에 자동으로 올라오는 방식**으로 해요.
- 발신번호, 발송 업체, Edge Function 배포는 진행하지 않아요. `supabase/functions/njs-visit-sms/`와 `njs_notifications` 대기열은 남아 있지만 쓰지 않아요.

### 문제와 수정
- **구조**: 고객의 방문 문의·방문예약은 원래부터 `njs_requests`에 저장되고 접수함이 그대로 읽어요.
- **문제**: 접수함과 상단 새 요청 숫자는 화면을 열 때만 불러와서, 열어 둔 채로는 '새로고침'을 눌러야 새 요청이 보였어요.
- **수정**: `src/lib/useAutoRefresh.ts`(신규)를 접수함 목록(`AdminRequests.tsx`)과 관리자 상단(`AdminLayout.tsx`의 `AdminHeader`)에 적용했어요.
  - 화면이 보이는 동안 20초마다, 그리고 탭이나 휴대폰 화면으로 돌아오는 순간 다시 불러와요.
  - 새 요청이 있으면 브라우저 탭 제목이 '(N) 내집쇼츠 Studio'로 바뀌어요.
  - 상단 '예약·문의 접수함' 탭의 빨간 숫자는 Studio의 어느 화면에 있든 갱신돼요.

### 검증
- 데모: 접수함을 열어 둔 상태에서 고객 방문예약 1건을 넣었어요. 새로고침 없이 18초 뒤 목록에 나타났고, '새 요청 1건', 탭 숫자 1, 제목 '(1) 내집쇼츠 Studio'로 바뀌었어요.
- `npm run build` 통과, `test:sms` 6개 통과, `test:db` 17개 통과.
- **운영 반영**: 커밋 `035044b`를 main에 푸시했고, Vercel 배포가 성공했어요. 운영 번들은 `assets/index-C6a1E5eT.js`로 로컬 빌드와 같아요.
- **운영 확인**: Studio를 열어 둔 상태에서 22초 동안 `njs_requests` 조회가 4번 자동으로 일어났어요. 상단 숫자와 목록이 함께 갱신돼요.
- **운영 테스트 접수** (사용자 승인 "테스트 접수 넣어")
  - 고객 화면에서 접수: 아르크스 김포하늘채 상세에서 평면도 84A를 고르고 '방문예약 요청'을 눌렀어요. 폼에 84A가 미리 선택돼 있었어요.
  - 넣은 값: 이름 '테스트(운영점검)', 연락처 010-0000-0000, 희망 12월 1일 14:00, 문의 내용 '운영 점검용 테스트 접수'
  - 제출 결과: `njs_requests` INSERT 201, '방문예약 요청이 접수됐어요 / 요청 접수' 완료 화면.
  - Studio 접수함: 열어 둔 채로 **새로고침 없이 약 7초 뒤 자동으로 나타남**. '새 요청 1건', 탭 숫자 1, 제목 '(1) 내집쇼츠 Studio'.
  - 상세: 현장, 84A, 이름, 연락처, 희망 일시, 문의 내용, 접수 경로 '웹 접수'가 모두 맞게 나옴. 상태 버튼 4개에 '예약 확정'이 있음(방문예약).
  - 정리: 상태를 **'종료'**로 바꿨어요(새 요청 0건, 전체 1건). 접수는 삭제할 수 없어서 기록이 남아요.
  - 대기열 트리거도 동작해요. 상세의 'SMS 알림: 발송 대기'가 그 결과예요. SMS를 쓰지 않기로 해서 실제 발송은 없어요.
- **개선 제안**: SMS를 쓰지 않으니, 접수 상세의 'SMS 알림: 발송 대기' 줄을 숨기는 게 좋아요(오해 방지).

---

## 2026-11-30 · 뒤로가기 수정, Studio 아이콘, 알림 점검 (Claude Code)

코드는 고쳤지만 커밋·배포는 하지 않았어요. 운영 DB에도 쓰지 않았어요.

### 1. 이미지 확대·쇼츠 재생 중 뒤로가기
- **문제**: 상세에서 평면도나 단지배치도를 확대한 뒤 휴대폰 뒤로가기를 누르면, 확대 창만 닫히지 않고 현장 상세를 떠나 홈으로 돌아갔어요.
- **수정**: `src/lib/useBackToClose.ts`(신규)를 이미지 확대 창(`Lightbox.tsx`)과 쇼츠 재생 창(`Shorts.tsx`)에 적용했어요.
  - 창이 열릴 때 같은 주소로 기록을 하나 추가해서, 뒤로가기를 누르면 창만 닫혀요.
  - X 버튼이나 Esc로 닫으면 추가한 기록을 다시 빼서 기록이 쌓이지 않아요.
  - 개발 모드에서 화면이 두 번 그려질 때 기록이 중복으로 쌓이지 않게 막았어요.
- **확인** (데모, 390px)
  - 홈 → 상세 → 확대 → 뒤로가기: 상세에 남음
  - 확대 → X: 남는 기록 없음
  - 쇼츠 재생 → 뒤로가기: 상세에 남음
  - 그다음 뒤로가기: 홈으로 이동

### 2. 방문 문의·방문예약 알림 점검 (읽기 전용)
- **현재 상태**: 관리자 휴대폰으로 알림이 **가지 않아요**.
  - SMS Edge Function `njs-visit-sms`: 운영 Supabase에 **배포 안 됨** (`/functions/v1/njs-visit-sms` → 404 'Requested function was not found').
  - 발송 업체, 발신번호, 수신번호, 웹훅이 모두 미설정이에요. 코드에는 테스트용 발송(로그만 남김)만 있어요.
  - DB 대기열: 20261130 마이그레이션의 트리거가 **웹으로 들어온 방문예약에만** `njs_notifications` 행을 만들어요. 방문 문의는 처음 지시서 기준에 따라 알림 대상이 아니에요.
  - 운영 접수함: 새 요청 0건, 전체 0건이라 대기열 동작은 운영에서 아직 확인하지 못했어요. 테스트 접수는 사용자 확인 후에 해요.
- **지금 알 수 있는 방법**: 관리자 접수함 탭의 빨간 새 요청 숫자와 '새 요청 N건' 표시예요. 휴대폰 알림은 없어요.
- **알림을 받으려면**
  1. 발송 업체 선택(예: 솔라피, 알리고, NHN Cloud 등)과 발신번호 등록
  2. 업체 발송 코드를 `supabase/functions/njs-visit-sms/index.ts`의 `senderFromEnv()`에 추가
  3. Edge Function 배포, Secrets 설정(`NJS_WEBHOOK_SECRET`, `NJS_ADMIN_SMS_TO`, `NJS_SMS_PROVIDER`, 업체 키)
  4. Database Webhook 연결: `njs_notifications` INSERT → 함수
  5. 방문 문의도 알림을 받으려면 트리거 조건을 바꾸는 마이그레이션이 추가로 필요해요.

### 3. 관리자 Studio 이동 버튼
- **기존**: 처음 지시서("공개 화면에 관리자 링크 없음")에 따라 고객 화면 어디에도 버튼이 없었어요. `/admin` 주소를 직접 열어야 했어요.
- **추가**: 사용자 요청으로 모든 고객 화면 상단바 오른쪽에 자물쇠 아이콘(40×40, 회색, `aria-label` '관리자 Studio')을 넣었어요. 누르면 `/admin`으로 가고, Studio는 여전히 로그인과 관리자 권한이 있어야 열려요.
  - 모바일: 상단바 오른쪽 끝(오른쪽 여백 8px).
  - PC: '전화 상담' 버튼 오른쪽.
  - 파일: `src/components/Header.tsx`, `Icon.tsx`(`lock`), `styles.css`.

### 검증
- `npm run build` 통과, `test:sms` 6개 통과, `test:db` 17개 통과.
- **운영 반영 완료**: 사용자 승인 후 커밋 `e52e4f0`을 main에 푸시했고, Vercel 배포가 성공했어요.
  - 운영 번들: `assets/index-CZN9pYyw.js` (로컬 빌드와 같음)
  - 운영 확인 (390px)
    - 상단바 오른쪽 Studio 아이콘이 `/admin`으로 연결됨
    - 아르크스 김포하늘채 상세에서 이미지 확대 → 뒤로가기: 상세에 남음
    - 한 번 더 뒤로가기: 홈으로 이동
    - 운영에서 쇼츠 창은 확인하지 못했어요. 이 현장은 쇼츠가 0개예요.

---

## 2026-11-30 · 운영 사이트 관리자 로그인 준비와 첫 현장 자료 (Claude Code)

코드 변경, 원격 DB 쓰기, 마이그레이션 적용, 문자 발송은 하지 않았어요.

### 최신 상태 (사용자 전달 + 확인)
- GitHub main `8746c17`이 Vercel(ziproad/photocard-home) Production에 배포돼 있어요. Supabase 환경변수 2개 등록과 재배포는 사용자가 완료했어요.
- 운영 홈에 '공개된 현장이 아직 없어요'가 나오는 것을 사용자가 확인했어요.
- Supabase 적용 현황
  - 적용됨: `20261130_njs_details_notifications.sql`
  - 미적용: `20261201_njs_manual_requests.sql` (접수함 '직접 추가'에 필요)
- 관리자 `gi4859`: 생성과 권한 연결 완료. 로그인 앱은 이 아이디를 `gi4859@xn--220bt14a30fdse.kr`로 바꿔 로그인해요.

### 이번에 확인한 것
- 운영 `https://www.내집쇼츠.kr/admin`: '관리자 로그인' 화면이 열리고, 'Supabase 연결 설정이 없어 로그인할 수 없어요' 오류가 더 이상 나오지 않아요. 데모 안내도 없어요.
- 배포 번들 `assets/index-OmQwl8xz.js`는 로컬 `npm run build` 결과와 같은 파일명이에요.
- 아이디 칸에 `gi4859`를 입력해 두었고, 비밀번호는 사용자가 내장 브라우저에서 직접 입력해 로그인했어요.
- **로그인 성공** (운영 사이트, 내장 브라우저): `auth/v1/token` 200, `rpc/njs_is_admin` 200 → Studio 진입.
  - 현장 관리: 목록이 '등록된 현장이 없어요', 총 0곳으로 나옴. `njs_sites` 200.
  - 예약·문의 접수함: '새 요청 0건 · 전체 0건', 필터 3종(현장·요청 종류·상태), '직접 추가' 버튼, '아직 접수된 요청이 없어요'. `njs_requests` 200.
  - 현장 추가 화면: 편집 카드 9개. 기본값은 공개 상태 '비공개', 분양가 공개 '켜짐'.
  - 접수 직접 추가 화면: 열림. 현장이 0건이라 현장 선택지가 없음. 20261201 미적용이라 저장하면 안내 문구가 나올 예정(저장은 누르지 않음).
  - 이번 확인에서 보낸 요청은 모두 조회(GET)뿐이었고 운영 DB에는 쓰지 않았어요.
  - 내장 브라우저 패널 폭이 1024px보다 좁아서 PC 나란히 보기가 아닌 모바일 배치로 확인했어요.

### 첫 현장 등록: 아르크스 김포하늘채 (비공개 저장 완료)
- **출처**
  - 사용자가 붙여 준 블로그 글 본문 (`https://blog.naver.com/myshorts/224491305706`)
  - 사용자가 보낸 평면도 8장
  - 블로그는 내장 브라우저와 웹 가져오기 도구 모두에서 안전 제한으로 열리지 않아, 본문을 받아서 썼어요.
- **저장**: 사용자 승인("이대로 저장해") 후 운영 관리자 화면에서 저장했어요.
  - `njs_sites` 201, `njs_site_types` 201
  - 현장 id `e5696748-2b66-45f6-8a87-ac0c57b3dc7b`
- **저장된 값** (DB에서 다시 불러와 확인)
  - 기본: 현장명 아르크스 김포하늘채, 지역 경기, 분양중, 아파트, 주소 '김포시 양촌읍 양곡리 174-2번지 일원', 한 줄 소개 '김포 양촌읍 1,200세대 대단지 (지역주택조합)'
  - 사업개요 8행: 사업명, 소재지, 건축 규모, 동 수, 세대수, 주택형, 추진 현황, 단지 시설
  - 평형 8개, 모두 활성: 63A·63B·63C·74A·74B·84A·84B·84C
    - 면적·설명(세대수 포함)은 평면도 표 기준이에요.
    - 타입별 분양가는 조합원 분담금(26평형 2억 7천만원대, 30평형 3억 1천만원대, 34평형 3억 4천만원대)이에요.
    - 블로그에 적힌 74A '472세대'는 74㎡ 전체 수치라서, 평면도 기준 74A 338세대를 넣었어요.
  - 분양가 안내 3줄(주의 문구 포함), 분양가 공개 켜짐, 혜택 4줄(주의 문구 포함), 입지환경 7줄(주의 문구 포함)
  - 블로그 글 주소 입력, 공개 상태 **비공개**
- **비공개 확인**: 비로그인 REST `njs_public_sites`와 `njs_public_site_types`는 200(0건), `njs_sites`는 401.
- **평면도 이미지는 아직 올리지 못했어요.**
  - 파일 위치: `C:\ai\site-assets\gimpo-hanulchae\plan-<타입>.jpg`. 이 폴더는 `.gitignore`에 추가했어요.
  - 처음에는 이 PC에서만 열리는 임시 파일 서버를 띄워 관리자 화면이 파일을 받아 올리게 하려 했어요. 서버는 정상 응답했지만, 브라우저가 공개 사이트에서 로컬 주소로 보내는 요청을 막았어요(Private Network Access). 우회하지 않고 서버를 종료했어요.
  - 그래서 사용자가 편집 화면의 각 타입 '이미지 선택'에서 직접 골라야 해요.
- **대표 사진**: 사용자가 메인 조감도(야경 단지 이미지)를 대표 사진으로 지정했어요. 채팅 이미지로만 받아 PC에 파일이 없고, 브라우저 제한도 같아서 사용자가 '대표 사진 → 이미지 선택'으로 직접 올렸어요.
- **사진 업로드 완료와 공개 상태** (사용자 저장 후 DB에서 다시 불러와 확인)
  - 연결된 사진: 대표 사진 1장(1600×900, 435KB), 평면도 8장(8개 타입 모두 서로 다른 파일, 각 1502×847, 142~154KB), 단지배치도.
  - Storage 업로드가 운영에서 처음 검증됐어요. 업로드 요청은 200이었고, 공개 주소로 이미지를 받을 수 있어요.
  - 업로드 요청은 13건이었어요. 교체되거나 연결되지 않은 파일이 Storage에 남아 있을 수 있어요(정리 기능 없음).
  - **사용자가 저장할 때 공개 상태가 '공개'로 저장돼, 현장이 고객에게 공개됐어요.** 공개 API `njs_public_sites`에 이 현장 1건, `njs_public_site_types`에 8건이 나와요.
- **공개된 고객 화면 확인** (운영, 내장 브라우저)
  - 홈: '추천 분양 현장 1곳'. 카드는 '아르크스 김포하늘채 / 김포시 양촌읍 양곡리 / 아파트 · 조합원 분담금 기준 26평형 …'이고 사진이 정상으로 뜸. 경기 탭 1건, 인천 탭 0건.
  - 상세
    - 분양중 배지, 대표 사진 표시. 섹션 5개, 처음에는 사업개요만 펼쳐짐(8행).
    - 평면도 칩 8개와 평면도 이미지 표시. 63A 설명은 '전용 63.94㎡ · 공급 86.04㎡ (26.03평) / … 216세대'.
    - 타입별 분양가 8행, 혜택 4줄. 쇼츠 영역 없음.
    - 블로그 버튼이 해당 글로 연결됨. '방문예약 요청'은 `/sites/<id>/request?kind=visit`로 연결됨.
  - 가로 넘침 없음.
  - **개선 제안**: 홈 카드에는 분양가 안내의 첫 줄이 나와서 문장이 길게 잘려요. 첫 줄을 '2억 7천만원대부터 (조합원 분담금)'처럼 짧게 바꾸면 카드가 깔끔해져요.
- **비워 둔 항목**: 단지배치도, 입지 이미지, 쇼츠, 입주 예정일.
- 이 저장으로 운영에서 현장·평형 저장(INSERT)이 처음 검증됐어요. 사진 업로드(Storage)는 아직 검증되지 않았어요.

### 첫 현장 등록에 필요한 자료
관리자 화면 입력 칸 기준이에요. 사용자가 준 정보와 평형만 입력하고, 비어 있는 항목은 고객 화면에 표시되지 않아요.

| 구분 | 항목 | 필수 여부 | 메모 |
| --- | --- | --- | --- |
| 기본 | 현장명 | 필수 | 120자 이내 |
| 기본 | 지역 | 필수 | 서울·인천·경기·부산 등. 인천·서울·경기 외에는 홈 '그외' 탭에 나와요 |
| 기본 | 분양 상태 | 기본값 분양중 | 분양중 / 분양예정 / 분양완료 |
| 기본 | 분양 유형 | 기본값 아파트 | 아파트 / 오피스텔 / 민간임대 / 도시형생활주택 |
| 기본 | 주소 | 선택 | 홈 카드에는 앞부분(시·구·동)만 보여요 |
| 기본 | 한 줄 소개 | 선택 | 상세 제목 아래에 나와요 |
| 사진 | 대표 사진 | 공개하려면 필수 | JPG·PNG·WEBP. 올릴 때 가로 1600px JPG로 줄여서 저장해요 |
| 사업개요 | 사업명·소재지·세대수·동 수·층수·입주 예정 | 선택 | 값이 있는 줄만 표시돼요. 항목 추가도 가능 |
| 입지환경 | 교통·교육·생활 편의 문구, 입지 이미지 | 선택 | 한 줄에 하나씩 |
| 단지배치도 | 이미지 1장 | 선택 | 고객이 눌러서 확대할 수 있어요 |
| 평형 타입 | 타입 이름(예: 84A) | 타입마다 필수 | 한 번 등록하면 평면도, 타입별 분양가, 방문 문의·예약 폼에 함께 쓰여요 |
| 평형 타입 | 면적, 평면도 이미지, 설명, 타입별 분양가 | 선택 | 활성 체크를 끄면 고객 화면과 폼에서 빠져요 |
| 분양가 | 분양가 안내, 혜택 | 선택 | 입력한 내용만 표시돼요 |
| 분양가 | 분양가 공개 여부 | 기본값 공개 | 끄면 분양가와 타입별 분양가가 화면과 공개 API에서 모두 빈 값이 돼요 |
| 쇼츠 | YouTube 쇼츠 주소와 제목 | 선택 | 없으면 쇼츠 영역이 통째로 빠져요 |
| 블로그 | 현장 블로그 글 주소 | 선택 | https://로 시작. 입력하면 상세 하단에 블로그 버튼이 생겨요 |
| 공개 | 공개 / 비공개 | 기본값 비공개 | 새 현장은 노출 순서 맨 위로 저장돼요 |

### 공개 전 확인 순서 (권장)
1. 현장을 **비공개**로 저장해요.
2. 관리자 편집 화면에서 대표 사진, 평형 목록(이름·활성 여부), 블로그 링크, 분양가 공개 설정을 확인해요.
3. 확인이 끝나면 공개로 바꿔요.
4. 공개 후 비로그인으로 홈 카드와 상세를 확인해요. 분양가를 숨긴 현장이면 공개 API 응답(`njs_public_sites`, `njs_public_site_types`)의 `price`가 빈 값인지도 확인해요.

비공개 현장은 고객 화면에서 열리지 않아서, 공개 전에 고객 화면 그대로 미리 보는 기능은 없어요. 공개 전 확인은 관리자 편집 화면에서 해요.

### 사용자 확인이 필요한 작업 (진행 전 알림)
- 운영 DB에 테스트 예약·문의 넣기 (고객 접수 → 관리자 조회와 상태 변경 검증)
- `20261201_njs_manual_requests.sql` 적용
- 실제 SMS 발송 (Edge Function 배포와 발송 업체 설정이 먼저 필요)

### 남은 작업
1. ~~`gi4859` 로그인 → 현장 관리·예약·문의 접수함이 열리는지 확인~~ 완료
2. 첫 현장 '아르크스 김포하늘채': 사진 9장과 단지배치도 연결 완료. **공개 유지로 사용자가 확정했어요.**
   - 선택: 분양가 안내 첫 줄을 짧게 수정(홈 카드 가독성)
3. 위의 사용자 확인이 필요한 작업들
4. 블로그 홈 주소와 문자 수신번호를 확정해서 Vercel 환경변수에 넣기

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
