# 내집쇼츠

고객이 휴대폰으로 분양 현장을 찾아 상세·블로그·쇼츠를 보고 방문 문의나 방문예약을 요청하는 모바일 웹이에요. 운영자는 별도 관리자 로그인(`/admin`)으로 현장과 접수를 관리해요.

- **고객 화면**: 회원가입 없이 열람. 홈(배너 → 쇼츠·인스타·블로그·문자 → 지역 탭 → 현장 카드), 현장 상세(5개 접이식 섹션, 쇼츠, 블로그 버튼), 방문 문의·방문예약 폼
- **내집쇼츠 Studio** (`/admin`, 공개 화면에 링크 없음): Supabase 이메일·비밀번호 로그인 + 관리자 권한 확인, 현장·평형 타입 관리, 예약·문의 접수함

진행 상황, 원격에 적용할 SQL, 운영 설정은 [HANDOFF.md](HANDOFF.md)를 보세요.

## 실행

Node.js 22 이상을 권장해요 (`npm run test:sms`가 Node의 TypeScript 실행 기능을 써요).

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # 타입 검사 + 프로덕션 빌드 (dist/)
npm run test:sms   # 방문예약 SMS 알림 흐름 테스트 (DB·문자 발송 없음)
npm run test:push  # 관리자 웹 푸시 흐름 테스트 (발송 없음)
npm run test:db    # bootstrap + 모든 마이그레이션을 로컬 Postgres(PGlite)에 실행해 역할별 권한 검사
npm run test:db:prod  # 운영과 같은 조건(20261201 미적용)으로 같은 검사
```

- `.env.local`이 없으면 `npm run dev`는 **데모 모드**로 열려요. 예시 데이터는 이 브라우저에만 저장되고, 관리자 로그인은 `admin@demo.test` / `demo1234`(권한 없는 계정은 `user@demo.test`)예요.
- Supabase에 연결하려면 `.env.example`을 `.env.local`로 복사하고 publishable key를 넣어요. 운영 빌드에 키가 없으면 데모 데이터 없이 "연결 설정이 끝나지 않았어요" 안내만 나와요.

## 화면 주소

| 화면 | 주소 |
| --- | --- |
| 홈 | `/` |
| 현장 상세 | `/sites/:id` (`?type=` 선택한 평형) |
| 방문예약 / 방문 문의 | `/sites/:id/request?kind=visit` / `?kind=consultation` |
| Studio 현장 관리 | `/admin` |
| 현장 추가 / 수정 | `/admin/sites/new` / `/admin/sites/:id` |
| 예약·문의 접수함 / 상세 | `/admin/requests` / `/admin/requests/:id` |

History API 라우팅이라 호스팅에서 모든 경로를 `index.html`로 돌려줘야 해요 (`vercel.json`에 설정됨).

## 구조

```
src/
  types.ts                 도메인 타입 (Site, SiteType, CustomerRequest …)
  config.ts                대표번호·채널 주소 (미확인 주소는 env로, 비면 버튼 비활성)
  router.ts                History API 라우터
  data/backend.ts          데이터 접근 인터페이스
  data/supabaseBackend.ts  Supabase 구현 (njs_* 테이블, Storage njs-site-images)
  data/demoBackend.ts      키 없는 개발용 데모 구현 + demoSeed.ts
  pages/                   Home, SiteDetail, RequestForm
  pages/admin/             AdminLayout(로그인·권한), AdminSites, AdminSiteEdit, AdminRequests (지연 로딩)
  components/              Header, Channels, SiteCards, Shorts, Lightbox, Feedback, Icon
  lib/                     kst(한국 시간), phone, image(업로드 전 축소), url
supabase/
  naejipshorts-bootstrap.sql                     원격에 이미 적용된 기준 스키마 (다시 실행 금지)
  migrations/20261130_njs_details_notifications.sql  추가 마이그레이션 (미적용)
  njs-legacy-import.sql                          기존 구글 시트 현장 1회 이전 (미적용)
  functions/njs-visit-sms/                       관리자 SMS 알림 Edge Function (미배포)
  schema.sql                                     1차 초안 (폐기, 참고용)
scripts/test-sms-flow.ts   SMS 알림 흐름 테스트
```
