-- 기존 홈페이지(구글 시트) 현장 1회 이전용 (NOT APPLIED YET).
-- 출처: 공개 구글 시트 CSV(2026-11-30 조회)와 이전 사이트 js/data.js에 있던 확인된 값만 옮깁니다. 원본 시트는 수정하지 않습니다.
-- 모두 비공개(published = false)로 들어가니 Studio에서 사진·가격 등을 확인한 뒤 공개하세요.
-- 같은 이름의 현장이 이미 있으면 건너뜁니다. 20261130_njs_details_notifications.sql 적용 후 실행하세요.
-- 메모: 시트 상태 '마감임박'은 DB 허용값이 아니어서 '분양중'으로 옮깁니다. 시트의 '홈페이지' 주소는 블로그 글이 아니므로 옮기지 않습니다.
--       대표 이미지(visual-bg-01~03.jpg)는 이전 저장소 기록(커밋 688c65d의 img/)에 있으니 Studio에서 직접 올려 주세요.
begin;

with src(name, region, address, sale_type, status, summary, scale, types, sort_order) as (
  values
    ('센트나인 등촌', '서울', '서울시 강서구 등촌동 365-21일원', '아파트', '분양중', '', '총 962세대 지하 5층 ~ 지상 21층 / 18개동', '49㎡·59㎡·84㎡', 1),
    ('시티오씨엘 9단지', '인천', '용현·학익 1블록 도시개발사업 공동3BL', '아파트', '분양중', '', '총 1,949세대 지하 2층 ~ 지상 49층 / 9개동', '59㎡·75㎡·84㎡·95㎡·101㎡·110㎡', 2),
    ('서동탄역 랜시티', '경기', '', '민간임대', '분양중', '10년 장기 민간임대아파트', '약 1,500세대 지하 3층 ~ 지상 29층 / 14개동', '59㎡·84㎡', 3)
),
inserted as (
  insert into public.njs_sites (name, region, address, sale_type, status, summary, overview, published, sort_order)
  select s.name, s.region, s.address, s.sale_type, s.status, s.summary,
         jsonb_build_array(jsonb_build_object('label', '규모', 'value', s.scale)),
         false, s.sort_order
    from src s
   where not exists (select 1 from public.njs_sites x where x.name = s.name)
  returning id, name
)
insert into public.njs_site_types (site_id, label, sort_order)
select i.id, t.label, t.ord
  from inserted i
  join src s on s.name = i.name
  cross join lateral unnest(string_to_array(s.types, '·')) with ordinality as t(label, ord);

commit;
