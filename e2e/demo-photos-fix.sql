-- TOURS: superseded by e2e/demo-tour-galleries.sql (photos of each tour's own sights, applied
-- to the linked project on 2026-11-28). Running the tour update below would put the city
-- photo first again. The stays (properties) part is still unapplied.
-- Repairs photos on DEMO rows already loaded from an older e2e/demo-community-seed.sql.
-- That version gave destinations without photos a gallery of an empty entry, the
-- generic suitcase photo and food from other cities (bánh mì Phượng is Hội An,
-- cơm tấm Ba Ghiền is TP.HCM). This keeps only photos that belong to the row's
-- city and starts every gallery with the city's photo. Tour pages show the first
-- gallery photo; cover_url is left alone (the schema accepts only https links). Only demo IDs are touched
-- (d1…/d9… with the demo suffix); partner content is left alone.
-- Run once, in the same project the seed was loaded into:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f e2e/demo-photos-fix.sql
begin;

create temp table demo_city_photo(name text primary key, image text not null) on commit drop;
insert into demo_city_photo values
  ('Hà Nội','/media/cities/hanoi.jpg'),
  ('Hội An','/media/cities/hoian.jpg'),
  ('Đà Nẵng','/media/cities/danang.jpg'),
  ('TP. Hồ Chí Minh','/media/cities/hcmc.jpg'),
  ('Đà Lạt','/media/cities/dalat.jpg'),
  ('Huế','/media/cities/hue.jpg'),
  ('Phú Quốc','/media/cities/phuquoc.jpg'),
  ('Nha Trang','/media/cities/nhatrang.jpg'),
  ('Ninh Bình','/media/cities/ninhbinh.jpg'),
  ('Cần Thơ','/media/cities/cantho.jpg'),
  ('Sa Pa','/media/cities/sapa.jpg'),
  ('Phan Thiết','/media/cities/phanthiet.jpg'),
  ('Hạ Long','/media/cities/halong.jpg'),
  ('Hải Phòng','/media/cities/haiphong.jpg'),
  ('Hà Giang','/media/cities/hagiang.jpg'),
  ('Quảng Bình','/media/cities/quangbinh.jpg'),
  ('Quy Nhơn','/media/cities/quynhon.jpg'),
  ('Phú Yên','/media/cities/phuyen.jpg'),
  ('Buôn Ma Thuột','/media/cities/buonmathuot.jpg'),
  ('Vũng Tàu','/media/cities/vungtau.jpg'),
  ('Châu Đốc','/media/cities/chaudoc.jpg'),
  ('Côn Đảo','/media/cities/condao.jpg');

create function pg_temp.demo_gallery(p_gallery text[], p_city text) returns text[] language sql immutable as $$
  select coalesce(array_agg(g order by n), '{}') from (
    select g, min(n) as n from (
      select (select image from demo_city_photo where name = p_city) as g, 0 as n
      union all
      select g, n from unnest(p_gallery) with ordinality u(g, n)
      where g is not null and g <> '/media/hero-travel.png'
        and not (g = '/media/places/banh-mi-phuong.jpg' and p_city <> 'Hội An')
        and not (g = '/media/places/com-tam-ba-ghien.jpg' and p_city <> 'TP. Hồ Chí Minh')
    ) all_photos where g is not null group by g
  ) kept
$$;

update public.tours t set gallery = pg_temp.demo_gallery(t.gallery, t.destination)
where t.id::text ~ '^d9000000-0000-4000-8000-';

update public.properties p set gallery = pg_temp.demo_gallery(p.gallery, p.city)
where p.id::text ~ '^d[0-9]000000-0000-4000-8000-';

commit;
