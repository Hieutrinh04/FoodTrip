import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { PRESETS } from '../src/lib/busLayout.js'

// Normal partner accounts and normal payments. "Demo" is in each account and
// operator name; no special simulation checkout or permission bypass is used.
export const DEMO_BUS_COMPANIES = [
  ['01', 'Bắc Sơn', 'sleeper40', [['hanoi','Hà Nội','sapa','Sa Pa',360,280000],['hanoi','Hà Nội','ha-giang','Hà Giang',420,300000]]],
  ['02', 'Mây Trắng', 'limo9', [['hanoi','Hà Nội','sapa','Sa Pa',360,390000],['hanoi','Hà Nội','ninh-binh','Ninh Bình',120,160000]]],
  ['03', 'Vịnh Xanh', 'limo9', [['hanoi','Hà Nội','ha-long','Hạ Long',180,220000],['hai-phong','Hải Phòng','ha-long','Hạ Long',90,130000]]],
  ['04', 'Đông Bắc', 'seat29', [['hanoi','Hà Nội','cat-ba','Cát Bà',240,250000],['hanoi','Hà Nội','lang-son','Lạng Sơn',180,180000]]],
  ['05', 'Duyên Hải', 'limo9', [['da-nang','Đà Nẵng','hue','Huế',150,170000],['da-nang','Đà Nẵng','hoi-an','Hội An',60,90000]]],
  ['06', 'Miền Di Sản', 'seat29', [['hue','Huế','hoi-an','Hội An',210,200000],['da-nang','Đà Nẵng','quang-ngai','Quảng Ngãi',180,170000]]],
  ['07', 'Cao Nguyên', 'cabin22', [['ho-chi-minh-city','TP. Hồ Chí Minh','da-lat','Đà Lạt',420,350000],['nha-trang','Nha Trang','da-lat','Đà Lạt',240,240000]]],
  ['08', 'Biển Ngọc', 'sleeper40', [['ho-chi-minh-city','TP. Hồ Chí Minh','nha-trang','Nha Trang',480,320000],['ho-chi-minh-city','TP. Hồ Chí Minh','phan-thiet','Phan Thiết',210,190000]]],
  ['09', 'Đông Nam', 'limo9', [['ho-chi-minh-city','TP. Hồ Chí Minh','vung-tau','Vũng Tàu',150,200000],['ho-chi-minh-city','TP. Hồ Chí Minh','tay-ninh','Tây Ninh',150,170000]]],
  ['10', 'Miền Tây', 'sleeper40', [['ho-chi-minh-city','TP. Hồ Chí Minh','can-tho','Cần Thơ',240,190000],['ho-chi-minh-city','TP. Hồ Chí Minh','ben-tre','Bến Tre',150,140000]]],
  ['11', 'Sông Hậu', 'seat29', [['can-tho','Cần Thơ','chau-doc','Châu Đốc',180,150000],['can-tho','Cần Thơ','ca-mau','Cà Mau',210,180000]]],
  ['12', 'Phố Biển', 'cabin22', [['da-nang','Đà Nẵng','quy-nhon','Quy Nhơn',360,280000],['nha-trang','Nha Trang','cam-ranh','Cam Ranh',60,100000]]],
].map(([code, name, preset, routes]) => ({
  code, name: `Nhà xe Demo ${code} – ${name}`, accountName: `Tài khoản Demo ${code}`,
  email: `bus-demo-${code}@foodtrip.example.test`, preset,
  routes: routes.map(([from,fromName,to,toName,minutes,price]) => ({from,fromName,to,toName,minutes,price})),
}))

const literal = (value) => `'${String(value).replaceAll("'", "''")}'`

export function buildDemoBusSQL(companies = DEMO_BUS_COMPANIES) {
  const catalogue = companies.map((c) => ({ ...c, layout: PRESETS[c.preset].layout(), kind: PRESETS[c.preset].kind }))
  return `-- Run through the linked management API as the project owner.
-- Redirect stdout to a PRIVATE ignored file: it contains new login passwords.
-- Existing demo passwords, fares, published routes and tickets are preserved.
begin;
set local lock_timeout='5s';
set local statement_timeout='120s';
create temporary table demo_bus_credentials(email text, password text, account_name text, operator_id uuid) on commit preserve rows;
do $seed$
declare company jsonb; path jsonb; leg jsonb; u auth.users; op public.bus_operators;
  v_password text; v_vehicle uuid; v_route uuid; v_layout jsonb; v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  perform pg_advisory_xact_lock(hashtext('foodtrip-normal-demo-bus-network'));
  for company in select * from jsonb_array_elements(${literal(JSON.stringify(catalogue))}::jsonb) loop
    v_password:=null;
    select * into u from auth.users where lower(email)=lower(company->>'email');
    if u.id is not null and u.raw_user_meta_data->>'foodtrip_bus_demo' is distinct from company->>'code' then
      raise exception 'demo-email-already-used';
    end if;
    if u.id is null then
      v_password:=replace(gen_random_uuid()::text,'-','')||'Aa9!';
      insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,
        created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
        values('00000000-0000-0000-0000-000000000000',gen_random_uuid(),'authenticated','authenticated',company->>'email',
          extensions.crypt(v_password,extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}',
          jsonb_build_object('full_name',company->>'accountName','foodtrip_bus_demo',company->>'code'),now(),now(),'','','','')
        returning * into u;
      insert into auth.identities(id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
        values(gen_random_uuid(),u.id,u.id::text,jsonb_build_object('sub',u.id,'email',u.email,'email_verified',true),'email',now(),now(),now());
    end if;
    select * into op from public.bus_operators where applicant_id=u.id and name=company->>'name' and not is_simulated limit 1;
    if op.id is null then
      insert into public.bus_operators(applicant_id,name,phone,address,description,status,pay_online,pay_direct,commission_pct)
        values(u.id,company->>'name','0000000000','Văn phòng Demo – '||(company->'routes'->0->>'fromName'),
          'Nhà xe thuộc bộ tài khoản Demo FoodTrip. Quản lý xe, tuyến, vé và thanh toán theo quy trình đối tác thông thường.',
          'approved',true,true,10) returning * into op;
      insert into public.bus_members(operator_id,user_id,role) values(op.id,u.id,'owner');
      insert into public.bus_partner_profiles(operator_id,legal_name,contact_name,contact_email,fleet_size,service_area,accepted_version,accepted_at)
        values(op.id,company->>'name',company->>'accountName',u.email,4,
          (select string_agg(r->>'fromName'||' – '||(r->>'toName'),'; ') from jsonb_array_elements(company->'routes') r),
          'foodtrip-demo-provisioning-v1',now());
      insert into public.bus_application_events(operator_id,actor_id,action,note) values
        (op.id,u.id,'submitted','FoodTrip tạo tài khoản Demo theo yêu cầu quản trị.'),
        (op.id,null,'approved','Khởi tạo nhà xe Demo sử dụng quy trình đối tác thông thường.');
    end if;
    insert into demo_bus_credentials values(u.email,v_password,company->>'accountName',op.id);
    if op.status<>'approved' then continue; end if;
    perform set_config('request.jwt.claim.sub',u.id::text,true);
    v_layout:=company->'layout';
    for path in select * from jsonb_array_elements(company->'routes') loop
      for leg in select path union all select jsonb_build_object('from',path->>'to','fromName',path->>'toName','to',path->>'from','toName',path->>'fromName','minutes',path->'minutes','price',path->'price') loop
        select id into v_vehicle from public.bus_vehicles where operator_id=op.id and name=(leg->>'fromName')||' → '||(leg->>'toName') limit 1;
        if v_vehicle is null then
          v_vehicle:=public.bus_save_vehicle(op.id,null,(leg->>'fromName')||' → '||(leg->>'toName'),company->>'kind',v_layout);
        end if;
        select id into v_route from public.bus_routes where operator_id=op.id and from_stop=leg->>'from' and to_stop=leg->>'to' limit 1;
        if v_route is null then
          v_route:=public.bus_save_route(op.id,null,jsonb_build_object('from_stop',leg->>'from','from_name',leg->>'fromName','to_stop',leg->>'to','to_name',leg->>'toName',
            'pickup','Điểm đón Demo – '||(leg->>'fromName'),'dropoff','Điểm trả Demo – '||(leg->>'toName'),
            'duration_minutes',(leg->>'minutes')::integer,'free_cancel_hours',24,'published',true,'note','Tuyến thuộc tài khoản Demo FoodTrip.'));
        end if;
        if exists(select 1 from public.bus_routes where id=v_route and published) and exists(select 1 from public.bus_vehicles where id=v_vehicle and active) then
          perform public.bus_schedule_trips(v_route,v_vehicle,v_today,v_today+30,array['07:00','17:00'],(leg->>'price')::bigint);
        end if;
      end loop;
    end loop;
  end loop;
end $seed$;
commit;
select email,password,account_name,operator_id from demo_bus_credentials order by email;
`
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const index = process.argv.indexOf('--sql')
  if (index < 0 || !process.argv[index + 1]) throw new Error('Provide --sql <private output path>. The generator does not connect to a database.')
  writeFileSync(resolve(process.argv[index + 1]), buildDemoBusSQL(), 'utf8')
  console.log(`Prepared ${DEMO_BUS_COMPANIES.length} demo bus accounts; SQL contains no fixed passwords.`)
}
