-- DEMO data: a partner homestay and a food-tour operator in Đà Nẵng, with
-- their teams, published listing, tour, offers and community posts.
-- How to load it (locally or into an online demo project): docs/DEMO-DATA.md.
-- Accounts get the password chosen with  set demo.password = '...';
-- in the same session (these addresses do not exist):
--   hotel-owner@demo.example.test   chủ homestay Biển Xanh
--   hotel-staff@demo.example.test   nhân viên lễ tân Biển Xanh
--   tour-owner@demo.example.test    chủ đơn vị "Đà Nẵng Ăn Gì Tours"
--   guide@demo.example.test         hướng dẫn viên của đơn vị đó
--   traveller@demo.example.test     khách du lịch
--   admin@demo.example.test         quản trị viên
-- Re-running is safe: every row has a fixed id.
begin;
do $$ begin
  if char_length(coalesce(current_setting('demo.password', true), '')) < 10 then
    raise exception 'Đặt mật khẩu demo trước: set demo.password = ''...''; (ít nhất 10 ký tự)';
  end if;
end $$;

do $$
declare
  accounts text[][] := array[
    ['d0000000-0000-4000-8000-000000000001', 'hotel-owner', 'Trần Thu Hà'],
    ['d0000000-0000-4000-8000-000000000002', 'hotel-staff', 'Lê Minh Quân'],
    ['d0000000-0000-4000-8000-000000000003', 'tour-owner',  'Nguyễn Văn Phúc'],
    ['d0000000-0000-4000-8000-000000000004', 'guide',       'Phạm Thị Lan'],
    ['d0000000-0000-4000-8000-000000000005', 'traveller',   'Đỗ Hoàng Nam'],
    ['d0000000-0000-4000-8000-000000000006', 'admin',       'FoodTrip Admin']];
  a text[];
begin
  foreach a slice 1 in array accounts loop
    insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
      values('00000000-0000-0000-0000-000000000000', a[1]::uuid, 'authenticated', 'authenticated', a[2] || '@demo.example.test',
        extensions.crypt(current_setting('demo.password'), extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', a[3]), now(), now(), '', '', '', '')
      on conflict (id) do nothing;
    insert into auth.identities(id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
      values(a[1]::uuid, a[1]::uuid, a[1], jsonb_build_object('sub', a[1], 'email', a[2] || '@demo.example.test'), 'email', now(), now(), now())
      on conflict do nothing;
  end loop;
end $$;
insert into public.admin_users(user_id) values('d0000000-0000-4000-8000-000000000006') on conflict do nothing;

-- ── Homestay Biển Xanh (lodging partner) ─────────────────────────────────────
insert into public.properties(id, hotel_place_id, name, address, phone, email, property_type, city, lat, lng, description, photo_url,
    self_listed, gallery, amenities, check_in_time, check_out_time, cancellation_policy, house_rules, contact_name, room_count,
    star_rating, active, inventory_enabled)
  values('d0000000-0000-4000-8000-000000000101', 'ft-demo-bienxanh', 'Biển Xanh Homestay Mỹ Khê',
    '23 An Thượng 4, Mỹ An, Ngũ Hành Sơn, Đà Nẵng', '0905111222', 'hotel-owner@demo.example.test', 'homestay', 'Đà Nẵng',
    16.0503, 108.2466,
    'Homestay 8 phòng cách biển Mỹ Khê 3 phút đi bộ, giữa khu phố ăn đêm An Thượng. Chủ nhà người Đà Nẵng, sáng nào cũng có bánh mì và cà phê phin, cho thuê xe máy và chỉ quán mì Quảng, bánh tráng cuốn thịt heo ngon gần nhà.',
    null, true,
    array['/media/places/bai-bien-my-khe.jpg', '/media/cities/danang.jpg', '/media/places/mi-quang-ba-vi.jpg', '/media/places/banh-mi-phuong.jpg'],
    array['wifi', 'aircon', 'breakfast', 'motorbike_rental', 'laundry', 'non_smoking'],
    '14:00', '12:00', 'flexible',
    'Không hút thuốc trong phòng. Giữ yên lặng sau 22:00. Khách về muộn nhắn lễ tân để lấy mã cửa.',
    'Trần Thu Hà', 8, 0, true, false)
  on conflict (id) do nothing;
insert into public.property_managers(property_id, user_id, role) values
  ('d0000000-0000-4000-8000-000000000101', 'd0000000-0000-4000-8000-000000000001', 'owner')
  on conflict do nothing;
-- Staff go in separately so the "you were added" notification fires like it does from the portal.
insert into public.property_managers(property_id, user_id, role) values
  ('d0000000-0000-4000-8000-000000000101', 'd0000000-0000-4000-8000-000000000002', 'staff')
  on conflict do nothing;
insert into public.room_inventory(id, property_id, name, capacity, quantity, nightly_price) values
  ('d0000000-0000-4000-8000-000000000111', 'd0000000-0000-4000-8000-000000000101', 'Phòng đôi ban công hướng biển', 2, 4, 650000),
  ('d0000000-0000-4000-8000-000000000112', 'd0000000-0000-4000-8000-000000000101', 'Phòng gia đình 2 giường', 4, 2, 950000),
  ('d0000000-0000-4000-8000-000000000113', 'd0000000-0000-4000-8000-000000000101', 'Phòng đơn tiêu chuẩn', 1, 2, 380000)
  on conflict do nothing;
insert into public.property_payouts(property_id, bank_name, account_number, account_holder)
  values('d0000000-0000-4000-8000-000000000101', 'Vietcombank', '0041000123456', 'TRAN THU HA') on conflict do nothing;
update public.properties set terms_version = 1, terms_accepted_at = coalesce(terms_accepted_at, now())
  where id = 'd0000000-0000-4000-8000-000000000101';
-- Going live passes the same six-item check a real partner meets.
update public.properties set inventory_enabled = true where id = 'd0000000-0000-4000-8000-000000000101' and not inventory_enabled;

-- ── Đà Nẵng Ăn Gì Tours (tour operator) ──────────────────────────────────────
insert into public.tour_operators(id, applicant_id, name, contact, status, operator_type, cities, contact_name, contact_role, phone,
    description, terms_version, terms_accepted_at)
  values('d0000000-0000-4000-8000-000000000201', 'd0000000-0000-4000-8000-000000000003', 'Đà Nẵng Ăn Gì Tours',
    'Nguyễn Văn Phúc · 0905333444', 'approved', 'food_tour', array['Đà Nẵng', 'Hội An'], 'Nguyễn Văn Phúc', 'owner', '0905333444',
    'Nhóm hướng dẫn viên người Đà Nẵng, chuyên food tour đi bộ và xe máy buổi tối: quán gia đình lâu năm, chợ đêm và hải sản bờ biển, nhóm nhỏ tối đa 10 khách.',
    3, now())
  on conflict (id) do nothing;
insert into public.tour_members(operator_id, user_id, role, display_name) values
  ('d0000000-0000-4000-8000-000000000201', 'd0000000-0000-4000-8000-000000000003', 'owner', 'Nguyễn Văn Phúc')
  on conflict do nothing;
insert into public.tour_members(operator_id, user_id, role, display_name) values
  ('d0000000-0000-4000-8000-000000000201', 'd0000000-0000-4000-8000-000000000004', 'guide', 'Phạm Thị Lan')
  on conflict do nothing;
insert into public.tour_operator_payouts(operator_id, bank_name, account_number, account_holder)
  values('d0000000-0000-4000-8000-000000000201', 'Techcombank', '19033344455566', 'NGUYEN VAN PHUC') on conflict do nothing;

insert into public.tours(id, operator_id, title, destination, description, meeting_point, published, summary, cover_url, gallery,
    highlights, schedule, includes, excludes, transport, start_point, child_policy, cancel_policy, notes)
  values('d0000000-0000-4000-8000-000000000202', 'd0000000-0000-4000-8000-000000000201',
    'Food tour đêm Đà Nẵng: mì Quảng, bánh tráng cuốn & hải sản', 'Đà Nẵng',
    'Bốn tiếng đi ăn như người Đà Nẵng: bắt đầu bằng tô mì Quảng ếch, sang bánh tráng cuốn thịt heo hai đầu da, kết thúc ở quán hải sản ven biển Mỹ Khê. Đi xe máy do hướng dẫn viên chở, nhóm tối đa 10 khách.',
    'Cổng chợ Hàn, 119 Trần Phú, Hải Châu', false,
    'Food tour buổi tối 4 tiếng qua 4 quán địa phương — mì Quảng, bánh tráng cuốn thịt heo, chè và hải sản Mỹ Khê, có xe máy đưa đón.',
    null,
    array['/media/places/mi-quang-ba-vi.jpg', '/media/places/banh-trang-cuon-thit-heo-tran.jpg', '/media/places/hai-san-be-man.jpg', '/media/places/bai-bien-my-khe.jpg'],
    array['4 quán gia đình mở trên 20 năm', 'Người địa phương chở bằng xe máy', 'Nhóm nhỏ tối đa 10 khách'],
    '[{"title":"17:30 — Chợ Hàn và mì Quảng","meals":"Mì Quảng ếch","body":"Gặp nhau ở cổng chợ Hàn, đi xe máy tới quán mì Quảng Bà Vị."},{"title":"18:45 — Bánh tráng cuốn thịt heo","meals":"Bánh tráng cuốn, nem lụi","body":"Học cách cuốn bánh tráng với rau rừng và mắm nêm."},{"title":"20:00 — Hải sản Mỹ Khê","meals":"Ốc, nghêu, mực nướng","body":"Ăn hải sản ở quán ven biển, kết thúc ở bãi biển Mỹ Khê lúc 21:30."}]'::jsonb,
    array['Đồ ăn ở 4 quán', 'Nước uống', 'Xe máy và mũ bảo hiểm', 'Hướng dẫn viên tiếng Việt / tiếng Anh'],
    array['Bia và đồ uống có cồn', 'Tiền tip'],
    'Xe máy', 'Cổng chợ Hàn',
    'Trẻ dưới 6 tuổi miễn phí khi ngồi cùng phụ huynh, không tính suất ăn riêng.',
    'Huỷ trước 48 giờ được hoàn 100%. Huỷ trong vòng 48 giờ không được hoàn tiền. Trời mưa lớn được dời ngày miễn phí.',
    'Báo trước nếu bạn ăn chay hoặc dị ứng hải sản để hướng dẫn viên đổi món.')
  on conflict (id) do nothing;
-- Departures: tomorrow evening and next week, both led by the guide (fires "guide.assigned").
insert into public.tour_departures(id, tour_id, starts_at, ends_at, capacity, price, guide_id) values
  ('d0000000-0000-4000-8000-000000000211', 'd0000000-0000-4000-8000-000000000202',
    ((now() at time zone 'Asia/Ho_Chi_Minh')::date + 1 + time '17:30') at time zone 'Asia/Ho_Chi_Minh',
    ((now() at time zone 'Asia/Ho_Chi_Minh')::date + 1 + time '21:30') at time zone 'Asia/Ho_Chi_Minh', 10, 590000,
    'd0000000-0000-4000-8000-000000000004'),
  ('d0000000-0000-4000-8000-000000000212', 'd0000000-0000-4000-8000-000000000202',
    ((now() at time zone 'Asia/Ho_Chi_Minh')::date + 7 + time '17:30') at time zone 'Asia/Ho_Chi_Minh',
    ((now() at time zone 'Asia/Ho_Chi_Minh')::date + 7 + time '21:30') at time zone 'Asia/Ho_Chi_Minh', 10, 590000,
    'd0000000-0000-4000-8000-000000000004')
  on conflict (id) do update set starts_at = excluded.starts_at, ends_at = excluded.ends_at, status = 'open' where not exists (select 1 from public.tour_reservations r where r.departure_id = tour_departures.id);
-- Publishing passes the same seven-item check a real operator meets.
update public.tours set published = true where id = 'd0000000-0000-4000-8000-000000000202' and not published;

-- ── Offers ────────────────────────────────────────────────────────────────────
insert into public.partner_offers(id, property_id, city_id, title, details, offer_type, terms_note, valid_from, valid_until, status, created_by) values
  ('d0000000-0000-4000-8000-000000000301', 'd0000000-0000-4000-8000-000000000101', 'danang', 'Ở 3 đêm tặng 1 buổi thuê xe máy',
    'Đặt từ 3 đêm trở lên qua FoodTrip được miễn phí thuê xe máy một ngày để đi ăn quanh Mỹ Khê.', 'free', 'Áp dụng đến hết tháng', current_date, current_date + 60, 'active',
    'd0000000-0000-4000-8000-000000000001')
  on conflict do nothing;
insert into public.partner_offers(id, operator_id, tour_id, city_id, title, details, offer_type, terms_note, valid_from, valid_until, status, created_by) values
  ('d0000000-0000-4000-8000-000000000302', 'd0000000-0000-4000-8000-000000000201', 'd0000000-0000-4000-8000-000000000202', 'danang',
    'Nhóm từ 4 người giảm 10%', 'Đặt food tour đêm cho nhóm từ 4 người trở lên được giảm 10% tổng tiền.', 'discount', null, current_date, current_date + 90, 'active',
    'd0000000-0000-4000-8000-000000000003')
  on conflict do nothing;

-- ── Community posts by the partners ──────────────────────────────────────────
insert into public.community_posts(id, user_id, author_name, body, place_name, address, lat, lng, created_at) values
  ('d0000000-0000-4000-8000-000000000401', 'd0000000-0000-4000-8000-000000000001', 'Trần Thu Hà',
    'Khách ở homestay hỏi mình nhiều nhất: sáng ăn gì gần biển? Mình hay chỉ mì Quảng Bà Vị — tô ếch đậm, rau sống tươi, đi xe máy 10 phút. Đến trước 8 giờ để khỏi chờ.',
    'Mì Quảng Bà Vị', '166 Lê Đình Dương, Hải Châu, Đà Nẵng', 16.0614, 108.2182, now() - interval '2 days'),
  ('d0000000-0000-4000-8000-000000000402', 'd0000000-0000-4000-8000-000000000003', 'Nguyễn Văn Phúc',
    'Bánh tráng cuốn thịt heo đúng kiểu Đà Nẵng phải có thịt heo hai đầu da luộc vừa tới, rau rừng và chén mắm nêm pha dứa. Quán Trần đông nhưng ra món nhanh — điểm dừng thứ hai trong food tour đêm của tụi mình.',
    'Bánh tráng cuốn thịt heo Trần', '4 Lê Duẩn, Hải Châu, Đà Nẵng', 16.0719, 108.2235, now() - interval '1 day')
  on conflict do nothing;

commit;
