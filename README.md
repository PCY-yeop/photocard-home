# 내집쇼츠

1인 운영자가 스마트폰으로 관리하는 아파트 분양 모바일 웹.

- **공개 홈페이지**: 회원가입 없이 분양 현장 열람 (검색·필터, 추천 현장, 분양 쇼츠, 최신 현장, 현장 상세, 전화·카카오톡 상담)
- **내집쇼츠 Studio**: 현장 추가·수정·삭제, 공개 여부, 메인 노출 순서 관리

현재 단계는 **클릭해 볼 수 있는 모바일 프로토타입**입니다. 데이터는 브라우저 localStorage에 저장되며 관리자 인증은 없습니다. 진행 상황과 남은 작업은 [HANDOFF.md](HANDOFF.md)를 보세요.

## 실행

Node.js 18 이상이 필요합니다.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # 타입 검사 + 프로덕션 빌드 (dist/)
```

## 화면 주소 (해시 라우팅)

| 화면 | 주소 |
| --- | --- |
| 모바일 홈 | `#/` |
| 전체 현장 목록 | `#/sites` |
| 현장 상세 | `#/sites/:id` |
| Studio 현장 목록 | `#/studio` |
| Studio 현장 추가 | `#/studio/new` |
| Studio 현장 수정 | `#/studio/:id/edit` |

디자인 레퍼런스: `naejipshorts-mobile-mockup.png` (왼쪽부터 홈, 현장 상세, 관리자 목록, 관리자 수정)

## 구조

```
src/
  types.ts                 도메인 타입 (Site, SiteSettings)
  router.ts                해시 라우터
  data/repository.ts       데이터 접근 계층 (SiteRepository 인터페이스 + localStorage 구현)
  data/seed.ts             샘플 데이터 (주소·가격·연락처·URL은 예시)
  data/useData.ts          데이터 로딩 훅
  components/              Header, ConsultBar, Shorts, SiteCards, SiteFilter, Feedback(Toast·Confirm), Icon
  pages/                   Home, SiteList, SiteDetail
  pages/studio/            StudioList, StudioEdit
  lib/image.ts             이미지 업로드 축소 (프로토타입 전용)
public/images/             샘플 이미지 (시안에서 잘라낸 사진 + SVG 스카이라인·평면도)
supabase/schema.sql        Supabase 스키마 초안 (아직 적용 안 함)
```
