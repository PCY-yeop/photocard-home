# 내집쇼츠 작업 기록 (HANDOFF)

다음 작업자(Codex 등)가 이어받을 수 있게 작업 내용을 남깁니다. 최신 항목을 위에 추가하세요.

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
