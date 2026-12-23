-- Run after the simulated partner fixtures. Never attach offers to real accounts.
begin;
set local lock_timeout='5s';
create temp table places(slug text primary key,lat float8,lng float8,hotel text,sights text[],photos text[]) on commit drop;
insert into places values
('hanoi',21.0285,105.8542,'Mộc Miên',array['Hồ Gươm','Phố cổ','Hồ Tây'],string_to_array('hanoi-hoankiem-2 hanoi-oldquarter-3 hanoi-westlake-2',' ')),
('hoian',15.8801,108.338,'Hiên Vàng',array['Làng rau Trà Quế','Rừng dừa Bảy Mẫu','Phố cổ Hội An'],string_to_array('hoian-traque-3 hoian-basketboat-1 hoian-oldtown-3',' ')),
('danang',16.0544,108.2022,'Gió Hàn',array['Bán đảo Sơn Trà','Lớp nấu mì Quảng','Cầu Rồng'],string_to_array('danang-sontra-3 danang-miquang-2 danang-dragon-3',' ')),
('hcmc',10.8231,106.6297,'Nắng Phố',array['Chợ Bến Thành','Chợ Lớn','Phố đi bộ Nguyễn Huệ'],string_to_array('hcmc-benthanh-2 hcmc-cholon-3 hcmc-night-2',' ')),
('dalat',11.9404,108.4583,'Thông Reo',array['Đồi chè Cầu Đất','Thác Datanla','Chợ đêm Đà Lạt'],string_to_array('dalat-caudat-2 dalat-datanla-2 dalat-market-3',' ')),
('hue',16.4637,107.5909,'Tím Biếc',array['Đại Nội','Lăng Tự Đức','Sông Hương'],string_to_array('hue-citadel-3 hue-tuduc-3 hue-dragonboat-2',' ')),
('phuquoc',10.2899,103.984,'Cát Mịn',array['Vườn tiêu','Nhà thùng nước mắm','Chợ đêm Dương Đông'],string_to_array('phuquoc-pepper-1 phuquoc-fishsauce-2 phuquoc-nightmarket-2',' ')),
('nhatrang',12.2388,109.1967,'Sóng Lam',array['Tháp Bà Ponagar','Suối khoáng','Đường biển Trần Phú'],string_to_array('nhatrang-ponagar-3 nhatrang-mudbath-3 nhatrang-beach-1',' ')),
('ninhbinh',20.2506,105.9745,'Sen Núi',array['Tam Cốc','Cố đô Hoa Lư','Phố cổ Hoa Lư'],string_to_array('ninhbinh-tamcoc-2 ninhbinh-hoalu-2 ninhbinh-hoalu-3',' ')),
('cantho',10.0452,105.7469,'Bến Xanh',array['Chợ nổi Cái Răng','Vườn trái cây','Bến Ninh Kiều'],string_to_array('cantho-cairang-3 cantho-orchard-2 mekong-boat-3',' ')),
('sapa',22.3364,103.8438,'Mây Trắng',array['Bản Cát Cát','Ruộng bậc thang Mường Hoa','Phố núi Sa Pa'],string_to_array('sapa-catcat-3 sapa-terraces-3 sapa-fansipan-2',' ')),
('phanthiet',10.9289,108.1021,'Bờ Cát',array['Đồi cát Mũi Né','Suối Tiên','Làng chài Mũi Né'],string_to_array('muine-dunes-2 muine-fairystream-3 muine-fishing-3',' ')),
('halong',20.9599,107.0425,'Cánh Buồm',array['Bờ vịnh Hạ Long','Bến du thuyền','Phố biển Bãi Cháy'],string_to_array('halong-bay-3 halong-cruise-2 halong-bay-2',' ')),
('haiphong',20.8449,106.6881,'Phượng Đỏ',array['Nhà hát thành phố','Lớp nấu bánh đa cua','Phố cảng'],string_to_array('haiphong-city-1 haiphong-banhdacua-2 haiphong-city-2',' ')),
('hagiang',22.8233,104.9836,'Đá Nở Hoa',array['Phố cổ Đồng Văn','Làng Lũng Cú','Chợ đêm Đồng Văn'],string_to_array('hagiang-dongvan-1 hagiang-lungcu-1 hagiang-dongvan-2',' ')),
('quangbinh',17.4689,106.6223,'Sông Son',array['Biển Nhật Lệ','Bờ sông Son','Phố Phong Nha'],string_to_array('quangbinh-nhatle-1 quangbinh-son-2 quangbinh-phongnha-2',' ')),
('quynhon',13.7829,109.2196,'Biển Ngọc',array['Eo Gió','Ghềnh Ráng','Phố biển Quy Nhơn'],string_to_array('quynhon-eogio-1 quynhon-ghenhrang-1 quynhon-kyco-3',' ')),
('phuyen',13.0955,109.3209,'Hoa Vàng',array['Mũi Điện','Gành Đá Đĩa','Bờ biển Tuy Hòa'],string_to_array('phuyen-muidien-1 phuyen-ganhdadia-3 phuyen-coast-3',' ')),
('buonmathuot',12.6667,108.05,'Hạt Nâu',array['Buôn Đôn','Xưởng rang cà phê','Phố cà phê'],string_to_array('bmt-buondon-3 bmt-coffee-1 bmt-buondon-1',' ')),
('vungtau',10.346,107.0843,'Hải Âu',array['Hải đăng','Bãi Sau','Phố bánh khọt'],string_to_array('vungtau-lighthouse-1 vungtau-beach-3 vungtau-banhkhot-3',' ')),
('chaudoc',10.7009,105.1167,'Tràm Thơm',array['Rừng tràm Trà Sư','Làng Chăm','Phố Núi Sam'],string_to_array('chaudoc-trasu-3 chaudoc-cham-2 chaudoc-nuisam-3',' ')),
('condao',8.6833,106.6,'Bàng Vuông',array['Bãi Đầm Trầu','Di tích nhà tù Côn Đảo','Đường ven biển Côn Sơn'],string_to_array('condao-beach-1 condao-prison-2 condao-beach-3',' '));

create temp table partners on commit drop as
select s.*,p.city,m.user_id,op.operator_id,'ft-demo-'||s.slug||'-garden' as place_id
from places s join public.properties p on p.hotel_place_id='ft-demo-'||s.slug||'-1'
join public.property_managers m on m.property_id=p.id and m.role='owner'
cross join lateral (
 select t.operator_id from public.tours t join public.tour_operators o on o.id=t.operator_id
 where t.destination=p.city and t.id::text like 'd5000000-0000-4000-8000-%'
 and o.id::text like 'd4000000-0000-4000-8000-%' and o.status='approved' and o.pay_online and t.published
 order by t.id limit 1
) op
where p.id::text like 'd2000000-0000-4000-8000-%' and m.user_id::text like 'd1000000-0000-4000-8000-%'
and p.active and p.inventory_enabled and p.pay_online;
do $$ begin
 if (select count(distinct city) from partners)<>22 then raise exception 'Missing simulated partners'; end if;
end $$;

insert into public.properties(id,hotel_place_id,name,address,city,lat,lng,description,active,inventory_enabled,
 property_type,pay_online,pay_at_property,star_rating,cancellation_policy,room_count)
select md5(place_id)::uuid,place_id,'Khách sạn '||hotel||' – '||city,'Trung tâm '||city,city,lat+0.003,lng-0.002,
 'Cơ sở mô phỏng tại '||city||'. Phòng đôi, phòng gia đình và căn hộ nhóm có khu sinh hoạt chung.',
 true,true,'hotel',true,true,3,'flexible',18 from partners on conflict do nothing;
insert into public.property_managers(property_id,user_id,role)
select p.id,s.user_id,'owner' from partners s join public.properties p on p.id=md5(s.place_id)::uuid and p.hotel_place_id=s.place_id
where not exists(select from public.property_managers where property_id=p.id) on conflict do nothing;

-- Existing simulated stays also need inventory for larger groups.
insert into public.room_inventory(id,property_id,name,capacity,quantity,nightly_price)
select md5(p.hotel_place_id||':'||r.label)::uuid,p.id,r.label,r.guests,r.stock,r.fare
from partners s join public.properties p on p.city=s.city
join public.property_managers m on m.property_id=p.id and m.role='owner'
cross join (values ('Phòng đôi hướng vườn',2,8,450000),('Phòng gia đình ban công',4,6,780000),
 ('Căn hộ nhóm 4 giường đôi',8,4,1480000)) r(label,guests,stock,fare)
where p.active and p.inventory_enabled and p.pay_online and (
 (p.id=md5(s.place_id)::uuid and p.hotel_place_id=s.place_id and m.user_id=s.user_id)
 or (r.guests=8 and p.hotel_place_id in ('ft-demo-'||s.slug||'-1','ft-demo-'||s.slug||'-2')
 and p.id::text like 'd2000000-0000-4000-8000-%' and m.user_id::text like 'd1000000-0000-4000-8000-%'
 and not exists(select from public.room_inventory where property_id=p.id and active and capacity>=8)))
on conflict do nothing;

create temp table programs on commit drop as
select md5('ft-local-'||s.slug||x.n)::uuid id,s.operator_id,s.city,s.sights[x.n] sight,
 '/media/tours/'||s.photos[x.n]||'.jpg' photo,'FT-'||upper(s.slug)||'-'||x.n code,x.*
from partners s cross join (values
 (1,'Khám phá buổi sáng',time '07:30',150,320000,'Dạo quanh điểm tham quan, nghe kể chuyện địa phương và chụp ảnh.'),
 (2,'Trải nghiệm buổi chiều',time '14:00',150,390000,'Cùng hướng dẫn viên khám phá văn hóa bản địa và thưởng thức món ăn nhẹ.'),
 (3,'Dạo phố buổi tối',time '18:30',120,250000,'Đi bộ theo nhóm nhỏ, ghé hàng quán và nếm hai món đặc sản.')
) x(n,label,departure,minutes,fare,activity);

insert into public.tours(id,operator_id,title,destination,description,meeting_point,published,published_at,
 summary,gallery,highlights,schedule,transport,tour_code,notes)
select id,operator_id,sight||' · '||label,city,'Tour mô phỏng tại '||city||'. '||activity,
 'Điểm hẹn FoodTrip – '||sight,true,now(),'Tour mô phỏng · '||activity,array[photo],array[sight,'Nhóm tối đa 16 khách'],
 jsonb_build_array(jsonb_build_object('title',sight,'body',activity,'meals','')), 'Đi bộ',code,'Chương trình mô phỏng, không tổ chức chuyến đi thực tế.'
from programs on conflict do nothing;

with added as (
 insert into private.tour_schedule_rules(tour_id,departure_time,weekdays,duration_minutes,capacity,price,window_days,notice_hours)
 select x.id,x.departure,array[1,2,3,4,5,6,7],x.minutes,16,x.fare,90,1 from programs x
 join public.tours t on t.id=x.id and t.operator_id=x.operator_id and t.tour_code=x.code
 on conflict do nothing returning tour_id
)
select sum(private.refresh_tour_schedule(tour_id)) as new_departures from added;
do $$ begin
 if (select count(*) from programs x join private.tour_schedule_rules r on r.tour_id=x.id)<>66
 or (select count(*) from partners where public.hotel_takes_bookings(place_id))<>22
 then raise exception 'Incomplete simulated catalogue'; end if;
end $$;
commit;
