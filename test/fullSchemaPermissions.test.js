import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { TOUR_TEMPLATES } from '../src/data/tourTemplates.js'
import { AIRPORTS, GROUND_STOPS } from '../src/lib/gettingThere.js'
import { createToursFromTemplates } from '../src/lib/tours.js'

// Every migration, replayed in order on a real in-memory PostgreSQL. Only what
// hosted Supabase provides is stubbed (auth, storage, pg_cron); no remote data.
const MIGRATIONS = new URL('../supabase/migrations/', import.meta.url)
const SUPABASE_STUBS = `
  create role anon; create role authenticated; create role service_role;
  create schema auth; create schema storage; create schema extensions; create schema cron;
  create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}', email_confirmed_at timestamptz, created_at timestamptz default now(), last_sign_in_at timestamptz, banned_until timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select current_user::text $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
  create table auth.mfa_factors(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, factor_type text default 'totp', status text not null default 'unverified');
  create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
  create publication supabase_realtime;
  create table cron.job(jobid bigserial primary key, jobname text unique, schedule text, command text, active boolean default true);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job(jobname,schedule,command) values(n,s,c) on conflict(jobname) do update set schedule=excluded.schedule, command=excluded.command returning jobid $$;
  create function cron.unschedule(n text) returns boolean language sql as $$ delete from cron.job where jobname=n returning true $$;
  grant usage on schema auth, public, storage to anon, authenticated, service_role;
  grant execute on all functions in schema auth to anon, authenticated, service_role;
  -- Hosted Supabase grants directly to the API roles, not only to PUBLIC.
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`
const NAMES = ['admin', 'owner', 'staff', 'otherOwner', 'tourOwner', 'tourManager', 'guide', 'customer', 'stranger']
const users = Object.fromEntries(NAMES.map((name, i) => [name, `00000000-0000-4000-8000-0000000000${String(i + 10)}`]))

test('all migrations on one schema: tenants, roles and private data', async (t) => {
  const db = new PGlite()
  async function as(name) {
    await db.exec('reset role')
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [users[name] ?? ''])
    await db.exec(name ? 'set role authenticated' : 'set role anon')
  }
  const rows = async (sql, args = []) => (await db.query(sql, args)).rows
  const denied = (sql, args = []) => assert.rejects(db.query(sql, args), /permission denied|not-|owners-only|only|forbidden|row-level security/i, sql)
  try {
    await db.exec(SUPABASE_STUBS)
    const files = (await readdir(MIGRATIONS)).filter((f) => f.endsWith('.sql')).sort()
    for (const file of files) {
      const sql = await readFile(new URL(file, MIGRATIONS), 'utf8')
      await assert.doesNotReject(db.exec(sql.replace(/create extension[^;]*;/gi, '')), file)
    }
    for (const [name, id] of Object.entries(users)) await db.query('insert into auth.users(id,email) values($1,$2)', [id, `${name}@example.test`])
    // Legacy/full-fare fixtures still exercise the original contract. New Demo
    // payment tests enable the deployment policies explicitly in their scope.
    await db.exec("update private.settings set value='1' where key='demo_hotel_transfer_divisor'; update private.settings set value='false' where key='demo_flight_bank'")
    await db.query('insert into public.admin_users(user_id) values($1)', [users.admin])
    const [{ id: property }] = await rows("insert into public.properties(hotel_place_id,name) values('hotel-a','Hotel A') returning id")
    const [{ id: otherProperty }] = await rows("insert into public.properties(hotel_place_id,name) values('hotel-b','Hotel B') returning id")
    await db.query("insert into public.property_managers(property_id,user_id,role) values($1,$2,'owner'),($1,$3,'staff'),($4,$5,'owner')", [property, users.owner, users.staff, otherProperty, users.otherOwner])
    const [{ id: operator }] = await rows("insert into public.tour_operators(applicant_id,name,contact,status) values($1,'Operator A','0900000000','approved') returning id", [users.tourOwner])
    await db.query("insert into public.tour_members(operator_id,user_id,role) values($1,$2,'owner'),($1,$3,'manager'),($1,$4,'guide')", [operator, users.tourOwner, users.tourManager, users.guide])
    const trip = (who, isPublic) => rows("insert into public.itineraries(user_id,duration,budget,people,transport,days,is_public) values($1,1,1,1,'motorbike','[]',$2) returning id", [users[who], isPublic])
    const [{ id: privateTrip }] = await trip('customer', false)
    const [{ id: sharedTrip }] = await trip('customer', true)
    await db.query("insert into public.notifications(user_id,kind,title,body) values($1,'k','t','private')", [users.customer])
    await db.query("insert into public.contact_messages(name,email,message) values('A','a@example.test','private message')")
    await db.query("insert into public.newsletter_subscribers(email) values('a@example.test')")

    await t.test('partner catalogue excludes inactive, unmanaged and inventoryless properties across search, quote and checkout',async()=>{
      await db.exec('reset role; begin')
      try {
        const [{id}]=await rows("insert into public.properties(hotel_place_id,name,active,inventory_enabled,lat,lng) values('catalogue-check','Partner check',true,true,15.88,108.33) returning id")
        const [{id:room}]=await rows("insert into public.room_inventory(property_id,name,capacity,quantity,nightly_price) values($1,'Room',2,3,200000) returning id",[id])
        const status=async()=>(await rows("select public.hotel_booking_status(array['catalogue-check']) as s"))[0].s
        const quote=async()=>(await rows("select public.hotel_room_quote('catalogue-check',current_date+5,current_date+6,1) as s"))[0].s
        await as('customer');assert.equal((await status()).length,0);assert.equal((await quote()).managed,false)
        await assert.rejects(rows("select public.reserve_partner_room($1,current_date+5,current_date+6,1,'Test guest','0912345678',null,200000,gen_random_uuid())",[room]),/hotel-not-bookable/)
        // The rejected statement aborts a transaction, so use a savepoint below for further state transitions.
      } finally {await db.exec('rollback; reset role')}
      await db.exec('begin')
      try {
        const [{id}]=await rows("insert into public.properties(hotel_place_id,name,active,inventory_enabled,lat,lng) values('catalogue-check','Partner check',true,true,15.88,108.33) returning id")
        await rows("insert into public.property_managers(property_id,user_id,role) values($1,$2,'owner')",[id,users.owner])
        await rows("insert into public.room_inventory(property_id,name,capacity,quantity,nightly_price) values($1,'Room',2,3,200000)",[id])
        await as(null)
        const catalogue=async()=>(await rows('select public.partner_hotels_near(15.88,108.33,30) as s'))[0].s
        assert.ok((await catalogue()).some(p=>p.id==='catalogue-check'&&Number(p.price_from)===200000))
        for(const change of ["update public.properties set active=false where id=$1","update public.properties set inventory_enabled=false where id=$1","update public.room_inventory set active=false where property_id=$1","delete from public.property_managers where property_id=$1"]){
          await db.exec('reset role; savepoint eligibility');await rows(change,[id]);await as(null)
          assert.equal((await catalogue()).some(p=>p.id==='catalogue-check'),false)
          assert.equal((await rows("select public.hotel_booking_status(array['catalogue-check']) as s"))[0].s.length,0)
          assert.equal((await rows("select public.hotel_room_quote('catalogue-check',current_date+5,current_date+6,1) as s"))[0].s.managed,false)
          await db.exec('reset role; rollback to savepoint eligibility')
        }
      } finally {await db.exec('rollback; reset role')}
    })

    await t.test('ecosystem diagnostics cover every scheduled lifecycle without leaking private configuration', async () => {
      await as('admin')
      const state=(await rows('select public.admin_runtime_status() as s'))[0].s
      assert.equal(state.jobs.length,14)
      for(const name of ['ft-expire-bus-holds','ft-expire-flight-demo-holds','ft-refresh-tour-schedules']) {
        assert.ok(state.jobs.some(j=>j.name===name && j.active))
      }
      assert.equal(state.payment_modes.flight_inventory,'demo')
      assert.equal(state.payment_modes.hotel_small_transfer,false)
      assert.equal(typeof state.upcoming_bus_trips,'number')
      assert.equal(typeof state.upcoming_tour_departures,'number')
      assert.equal('settings' in state,false)
      await db.exec('reset role')
    })

    await t.test('hotel overview uses stored small transfers and completed partial refunds', async () => {
      await db.exec('reset role; begin')
      try {
        await db.exec("update private.settings set value='1000' where key='demo_hotel_transfer_divisor'")
        await as('admin')
        const before=(await rows('select public.admin_overview() as s'))[0].s
        await db.exec('reset role')
        const [b]=await rows(`insert into public.bookings(user_id,hotel_place_id,hotel_name,room_key,room_name,price_per_night,check_in,check_out,nights,guests,total_price,guest_name,payment_status)
          values($1,'hotel-a','Overview Demo','r','Room',1920000,current_date+10,current_date+11,1,1,1920000,'Demo Guest','pending') returning id,transfer_total`,[users.customer])
        assert.equal(b.transfer_total,1920)
        await as('admin')
        assert.equal((await rows('select public.admin_overview() as s'))[0].s.pending_amount-before.pending_amount,1920)
        await db.exec('reset role')
        await rows("update public.bookings set payment_status='paid',paid_at=now() where id=$1",[b.id])
        await as('admin')
        const paid=(await rows('select public.admin_overview() as s'))[0].s
        assert.equal(paid.revenue_paid-before.revenue_paid,1920)
        assert.equal(paid.revenue_30d-before.revenue_30d,1920)
        await db.exec('reset role')
        await rows("update public.bookings set refund_status='completed',refund_amount=960 where id=$1",[b.id])
        await as('admin')
        assert.equal((await rows('select public.admin_overview() as s'))[0].s.refunded_amount-before.refunded_amount,960)
      } finally { await db.exec('reset role; rollback') }
    })

    await t.test('unified journey is account-scoped and ecosystem operations remain admin-only', async () => {
      await as()
      await denied('select public.my_journey_timeline()')
      await as('customer')
      const journey=(await rows('select public.my_journey_timeline() as s'))[0].s
      assert.deepEqual(journey.events,[])
      await denied('select public.admin_ecosystem_operations()')
      await as('admin')
      const ops=(await rows('select public.admin_ecosystem_operations() as s'))[0].s
      assert.ok(Array.isArray(ops.tasks))
      assert.equal(ops.finance.received,0)
      assert.equal(ops.finance.payout_pending,0)
      await db.exec('reset role')
    })

    await t.test('journey never exposes another traveller and cash report excludes mock/wrong-account/outgoing', async () => {
      await db.exec('reset role; begin')
      try {
        const make=async(who,title)=>(await rows(`insert into public.bookings(user_id,hotel_place_id,hotel_name,room_key,room_name,price_per_night,check_in,check_out,nights,guests,total_price,guest_name,payment_status)
          values($1,'hotel-a',$2,'r','Room',100000, '2099-01-01','2099-01-02',1,1,100000,'Guest','paid') returning id`,[users[who],title]))[0]
        const own=await make('customer','Own timeline room')
        await make('stranger','Private stranger room')
        await as('customer')
        let timeline=(await rows('select public.my_journey_timeline() as s'))[0].s
        assert.equal(timeline.events.length,1)
        assert.equal(timeline.events[0].id,'hotel:'+own.id)
        assert.equal(Date.parse(timeline.events[0].starts_at),Date.parse('2098-12-31T17:00:00Z'))
        assert.equal(JSON.stringify(timeline).includes('Private stranger room'),false)
        await db.exec('reset role')
        await rows("update public.bookings set fulfillment_status='guest_cancelled' where id=$1",[own.id])
        await as('customer')
        assert.deepEqual((await rows('select public.my_journey_timeline() as s'))[0].s.events,[])
        await db.exec('reset role')
        await rows(`insert into public.payment_transactions(id,provider,amount,outcome,raw) values
          (980000001,'sepay',1920,'no-booking','{}'),(980000002,'sepay-mock',1920000,'paid','{}'),
          (980000003,'sepay',999999,'wrong-account','{}'),(980000004,'sepay',888888,'outgoing','{}')`)
        await as('admin')
        const ops=(await rows('select public.admin_ecosystem_operations() as s'))[0].s
        assert.equal(ops.finance.received,1920)
        assert.equal(ops.finance.exception_receipts,1920)
        assert.equal(ops.totals.transfers,2)
        assert.ok(ops.tasks.some(k=>k.id==='transfer:980000001'))
      } finally {await db.exec('rollback; reset role')}
    })

    await t.test('every public table has row level security on', async () => {
      await db.exec('reset role')
      const open = await rows("select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity")
      assert.deepEqual(open, [])
    })

    await t.test('no admin function answers a guest or an ordinary account', async () => {
      await db.exec('reset role')
      const fns = await rows("select p.proname, p.pronargs from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'admin\\_%' and p.proname <> 'admin_log_delete' and p.prorettype <> 'trigger'::regtype")
      assert.ok(fns.length > 15, 'admin functions were found')
      for (const who of [null, 'customer', 'owner', 'tourOwner']) {
        await as(who)
        for (const { proname, pronargs } of fns) await denied(`select public.${proname}(${Array(pronargs).fill('null').join(',')})`)
      }
    })

    await t.test('the admin role itself cannot be granted by a non-admin', async () => {
      await as('customer')
      await denied('select public.admin_set_admin($1,true)', [users.customer])
      await denied('insert into public.admin_users(user_id) values($1)', [users.customer])
    })

    await t.test('property revenue and team: owner only, never staff or another tenant', async () => {
      await as('owner'); await db.query('select public.property_statement($1)', [property])
      assert.equal((await rows('select public.property_team($1) as team', [property]))[0].team.length, 2)
      for (const who of ['staff', 'otherOwner', 'customer', 'tourOwner']) {
        await as(who)
        await denied('select public.property_statement($1)', [property])
        assert.deepEqual((await rows('select public.property_team($1) as team', [property]))[0].team, [], who)
      }
      await as('staff')
      assert.deepEqual((await rows('select public.property_team($1) as team', [otherProperty]))[0].team, [], 'staff cannot read another team either')
      await denied("select public.owner_set_property_staff($1,'stranger@example.test',true)", [property])
      await as('otherOwner')
      await denied("select public.owner_set_property_staff($1,'stranger@example.test',true)", [property])
    })

    await t.test('tour terms and profile belong to the operator owner, not manager or guide', async () => {
      await db.exec('reset role')
      const [{ version }] = await rows("select version from public.partner_terms where kind='tour' order by version desc limit 1")
      for (const who of ['tourManager', 'guide', 'customer']) {
        await as(who)
        await denied('select public.tour_accept_terms($1,$2)', [operator, version])
        await denied('select public.tour_operator_update_profile($1,$2)', [operator, { description: 'x' }])
      }
      await as('tourOwner')
      await db.query('select public.tour_accept_terms($1,$2)', [operator, version])
      for (const who of ['guide', 'customer', 'owner']) { await as(who); await denied('select public.operator_statement($1)', [operator]) }
    })

    await t.test('private rows stay with their owner', async () => {
      for (const who of [null, 'stranger', 'owner']) {
        await as(who)
        assert.equal((await rows('select id from public.itineraries where id=$1', [privateTrip])).length, 0)
        if (who === null) await denied('select id from public.notifications')
        else assert.equal((await rows('select id from public.notifications')).length, 0)
        assert.equal((await rows('select id from public.contact_messages')).length, 0)
        assert.equal((await rows('select email from public.newsletter_subscribers')).length, 0)
      }
      await as('stranger')
      assert.equal((await rows('update public.itineraries set is_public=true where id=$1 returning id', [privateTrip])).length, 0)
      assert.equal((await rows('delete from public.itineraries where id=$1 returning id', [sharedTrip])).length, 0)
    })

    await t.test('a shared trip opens by its link only and cannot be listed', async () => {
      for (const who of [null, 'stranger']) {
        await as(who)
        const [{ trip: opened }] = await rows('select public.shared_itinerary($1) as trip', [sharedTrip])
        assert.equal(opened.id, sharedTrip)
        assert.equal('user_id' in opened, false, 'the owner is not exposed')
        assert.equal((await rows('select public.shared_itinerary($1) as trip', [privateTrip]))[0].trip, null)
        assert.equal((await rows('select id from public.itineraries where is_public')).length, 0, 'public trips cannot be enumerated')
        assert.deepEqual(await rows('select id,user_id from public.itineraries where id=$1', [sharedTrip]), [], 'knowing the id does not authorize direct table reads')
        assert.deepEqual(await rows('select id,user_id from public.itineraries'), [], 'unfiltered list cannot expose an owner')
        assert.equal((await rows('select public.shared_itinerary($1) as trip', ['00000000-0000-4000-8000-000000000099']))[0].trip, null, 'unknown links fail closed')
      }
      await as('customer')
      assert.equal((await rows('select id from public.itineraries')).length, 2, 'the owner still sees both')
      await rows('update public.itineraries set is_public=false where id=$1 returning id', [sharedTrip])
      await as(null)
      assert.equal((await rows('select public.shared_itinerary($1) as trip', [sharedTrip]))[0].trip, null, 'revoking closes the link')
      await as('stranger')
      assert.equal((await rows('select public.shared_itinerary($1) as trip', [sharedTrip]))[0].trip, null, 'revocation also applies to another authenticated account')
    })

    await t.test('city counts are public numbers, not a way into the venue store', async () => {
      await db.exec('reset role')
      await db.query(`insert into public.known_places(place_id,name,core,address,city,lat,lng,category,source)
        values('gid-1','Phở A','pho a','1 Phố','Hà Nội',21,105,'Quán phở','confirmed'),('gid-2','Bún B','bun b','2 Phố','Hà Nội',21,105,'Quán bún','confirmed'),
              ('gid-3','Hotel C','hotel c','3 Phố','Hà Nội',21,105,'Hotel','confirmed'),('map:x','Ghost','ghost','4 Phố','Hà Nội',21,105,null,'confirmed'),
              ('gid-4','Cơm D','com d','5 Phố','Huế',16,107,'Quán cơm','confirmed'),('gid-5','No city','no city','6 Phố',null,16,107,'Quán','confirmed')`)
      for (const who of [null, 'customer']) {
        await as(who)
        const counts = Object.fromEntries((await rows('select city, places::int as n from public.place_city_counts()')).map((r) => [r.city, r.n]))
        assert.deepEqual(counts, { 'Hà Nội': 2, 'Huế': 1 }, 'hotels, map placeholders and rows without a city are not counted')
        await denied('select place_id from public.known_places')
      }
    })

    await t.test('place facts: save counts without savers, one review per person, admin hides', async () => {
      await db.exec('reset role')
      await db.query(`update auth.users set raw_user_meta_data='{"full_name":"Trần Thị Mai"}' where id=$1`, [users.customer])
      await db.query("insert into public.saved_places(user_id,place_id) values($1,'pho-thin'),($2,'pho-thin')", [users.customer, users.stranger])
      const facts = async () => (await rows("select public.place_public_facts('pho-thin') as f"))[0].f
      await as(null)
      assert.equal((await facts()).saved, 2)
      await denied("select public.submit_place_review('pho-thin', 5, 'ngon')")
      assert.deepEqual(await rows('select user_id from public.saved_places'), [], 'who saved a place is never public')
      await as('customer')
      await rows("select public.submit_place_review('pho-thin', 4, 'Nước dùng đậm')")
      await rows("select public.submit_place_review('pho-thin', 5, 'Sửa lại: rất ngon')")
      await assert.rejects(db.query("select public.submit_place_review('pho-thin', 6, null)"), /invalid-rating/)
      assert.deepEqual((await facts()).mine, { rating: 5, comment: 'Sửa lại: rất ngon', hidden: false, hidden_note: null })
      await denied('select * from public.place_reviews')
      await as('stranger')
      let f = await facts()
      assert.equal(f.review_count, 1)
      assert.equal(f.items[0].author, 'Mai T.', 'the author shows as a short name')
      assert.equal('user_id' in f.items[0], false)
      assert.equal(f.mine, null)
      await rows("select public.delete_my_place_review('pho-thin')")
      assert.equal((await facts()).review_count, 1, 'one cannot remove another’s review')
      await denied(`select public.admin_set_place_review_hidden('${f.items[0].id}', true, 'spam')`)
      await as('admin')
      await rows(`select public.admin_set_place_review_hidden('${f.items[0].id}', true, 'Không liên quan')`)
      assert.equal((await rows('select jsonb_array_length(public.admin_list_place_reviews()) as n'))[0].n, 1)
      await as(null)
      f = await facts()
      assert.equal(f.review_count, 0)
      assert.equal(f.rating, null)
      await as('customer')
      assert.equal((await facts()).mine.hidden_note, 'Không liên quan', 'the author learns why it is hidden')
      await rows("select public.delete_my_place_review('pho-thin')")
      assert.equal((await facts()).mine, null)
    })

    await t.test('offers: stay owners and tour owners or managers write; the public sees current ones only', async () => {
      const offer = (target, extra = '') => `insert into public.partner_offers(${target.property ? 'property_id' : 'operator_id'},city_id,title,details,offer_type,valid_from,valid_until${extra ? ',' + extra.split('=')[0] : ''})
        values('${target.property ?? target.operator}','hanoi','Giảm giá thử','Ưu đãi dùng để kiểm thử quyền','discount',current_date,current_date + 30${extra ? `,${extra.split('=')[1]}` : ''}) returning id`
      for (const who of ['customer', 'staff', 'otherOwner', 'guide']) {
        await as(who)
        await denied(offer({ property }))
        await denied(offer({ operator }))
      }
      await as('owner')
      await denied(offer({ property }, "admin_hidden=true"))
      const [{ id: stayOffer }] = await rows(offer({ property }))
      await as('tourManager')
      const [{ id: tourOffer }] = await rows(offer({ operator }))
      await db.exec('reset role')
      const [{ id: pastOffer }] = await rows(`insert into public.partner_offers(operator_id,city_id,title,details,offer_type,valid_from,valid_until) values($1,'hue','Ưu đãi cũ','Ưu đãi đã hết hạn để kiểm thử','free',current_date - 40,current_date - 10) returning id`, [operator])
      await as('staff')
      assert.deepEqual((await rows('select id from public.partner_offers')).map((r) => r.id), [stayOffer], 'staff read their own stay’s offers only')
      assert.equal((await rows("update public.partner_offers set title='x' where id=$1 returning id", [stayOffer])).length, 0, 'staff cannot edit')
      await as(null)
      await denied('select id from public.partner_offers')
      const current = async (args = '') => (await rows(`select public.active_offers(${args}) as o`))[0].o
      const ids = (await current()).map((o) => o.id).sort()
      assert.deepEqual(ids, [stayOffer, tourOffer].sort(), 'expired offers are not public')
      assert.ok(!ids.includes(pastOffer))
      assert.equal((await current("p_hotel => 'hotel-a'"))[0].partner_name, 'Hotel A')
      assert.equal('created_by' in (await current())[0], false)
      await as('owner')
      const [{ admin_hidden: selfUnhide }] = await rows("update public.partner_offers set admin_hidden=false, hidden_note=null, status='active' where id=$1 returning admin_hidden", [stayOffer])
      assert.equal(selfUnhide, false)
      assert.equal((await rows("update public.partner_offers set operator_id=$2 where id=$1 returning property_id, operator_id", [stayOffer, operator]))[0].operator_id, null, 'an offer cannot move to another partner')
      await as('admin')
      await rows("update public.partner_offers set admin_hidden=true, hidden_note='Sai thông tin' where id=$1 returning id", [stayOffer])
      assert.equal((await rows('select jsonb_array_length(public.admin_list_offers()) as n'))[0].n, 3)
      await as('owner')
      const [{ admin_hidden: still }] = await rows("update public.partner_offers set admin_hidden=false, title='Giảm giá mới' where id=$1 returning admin_hidden", [stayOffer])
      assert.equal(still, true, 'the partner cannot undo an admin hide')
      await as(null)
      assert.deepEqual((await current()).map((o) => o.id), [tourOffer])
      await as('otherOwner')
      assert.equal((await rows('delete from public.partner_offers where id=$1 returning id', [tourOffer])).length, 0)
      await as('tourOwner')
      assert.equal((await rows('delete from public.partner_offers where id=$1 returning id', [tourOffer])).length, 1)
    })

    await t.test('food events: partners propose, only an admin publishes, the public sees published only', async () => {
      const event = (status = 'pending') => `insert into public.food_events(title_vi,summary,city_id,venue,weekly_days,weekly_start,weekly_end,status)
        values('Chợ đêm thử','Chợ đêm cuối tuần để kiểm thử quyền','hanoi','Phố Hàng Đào','{5,6}','18:00','23:00','${status}') returning id`
      await as('customer')
      await denied(event(), [])
      await as('staff')
      await denied(event(), [])
      await as('owner')
      await denied(event('published'))
      const [{ id: proposed }] = await rows(event())
      await denied("update public.food_events set status='published' where id=$1 returning id", [proposed])
      assert.equal((await rows("update public.food_events set review_note='ok', venue='Phố Hàng Đường' where id=$1 returning review_note", [proposed]))[0].review_note, null, 'review fields stay the admin’s')
      await as('tourManager')
      const [{ id: other }] = await rows(event())
      assert.equal((await rows('select id from public.food_events where id=$1', [proposed])).length, 0, 'another partner’s pending entry is not visible')
      for (const who of [null, 'customer']) {
        await as(who)
        assert.equal((await rows('select id from public.food_events')).length, 0, 'nothing is public before review')
      }
      await as('admin')
      const [{ reviewed_at: reviewed }] = await rows("update public.food_events set status='published' where id=$1 returning reviewed_at", [proposed])
      assert.ok(reviewed)
      for (const who of [null, 'stranger']) {
        await as(who)
        assert.deepEqual((await rows('select id from public.food_events')).map((r) => r.id), [proposed])
        assert.equal((await rows("update public.food_events set title_vi='hacked' where id=$1 returning id", [proposed])).length, 0)
      }
      await as('owner')
      assert.equal((await rows('delete from public.food_events where id=$1 returning id', [proposed])).length, 0, 'a published entry is the admin’s to change')
      await as('tourManager')
      assert.equal((await rows('delete from public.food_events where id=$1 returning id', [other])).length, 1, 'a pending entry can be withdrawn')
    })

    await t.test('tour page templates save as unpublished drafts of the operator only', async () => {
      const TYPES = { p_operator: 'uuid', p_tour: 'uuid', p_details: 'jsonb' }
      const rpc = async (name, args) => {
        const keys = Object.keys(args)
        const params = keys.map((k, i) => `${k} => $${i + 1}::${TYPES[k] ?? 'text'}`).join(',')
        return Object.values((await db.query(`select public.${name}(${params}) as r`, Object.values(args))).rows[0])[0]
      }
      const chosen = TOUR_TEMPLATES.filter((x) => x.schedule.length > 1).slice(0, 2)
      await as('tourManager')
      const { created, failed } = await createToursFromTemplates(operator, chosen, '12 Hàng Bạc, Hoàn Kiếm', { rpc })
      assert.deepEqual(failed, [])
      assert.equal(created.length, 2)
      await db.exec('reset role')
      for (const { template, tourId } of created) {
        const [tour] = await rows('select title, destination, published, summary, highlights, schedule, includes, cancel_policy, operator_id from public.tours where id=$1', [tourId])
        assert.equal(tour.title, template.title)
        assert.equal(tour.operator_id, operator)
        assert.equal(tour.published, false)
        assert.equal(tour.summary, template.summary)
        assert.deepEqual(tour.highlights, template.highlights)
        assert.equal(tour.schedule.length, template.schedule.length)
        assert.deepEqual(tour.includes, template.includes)
        assert.equal(tour.cancel_policy, null, 'no policy is invented')
      }
      await as('tourManager')
      await assert.rejects(db.query('select public.tour_publish($1,true)', [created[0].tourId]), undefined, 'a draft without photos or departures cannot go live')
      for (const who of ['guide', 'customer', 'owner']) {
        await as(who)
        const { created: none, failed: all } = await createToursFromTemplates(operator, chosen.slice(0, 1), '12 Hàng Bạc, Hoàn Kiếm', { rpc })
        assert.equal(none.length, 0, who)
        assert.equal(all[0].tourId, null, who)
      }
      // Later subtests pick "a tour of this operator"; leave them the one they expect.
      await db.exec('reset role')
      await db.query('delete from public.tours where id = any($1::uuid[])', [created.map((x) => x.tourId)])
    })

    await t.test('deleting an account: blocked by roles and payment records, clean accounts delete without dangling rows', async () => {
      const blockers = async (who) => { await as(who); return (await rows('select public.account_deletion_blockers() as b'))[0].b }
      assert.deepEqual(await blockers('stranger'), [])
      assert.deepEqual(await blockers('owner'), ['stay-partner'])
      assert.deepEqual(await blockers('tourManager'), ['tour-partner'])
      assert.ok((await blockers('admin')).includes('admin'))
      await as('customer')
      await denied('select public.account_deletion_blockers($1)', [users.owner])
      await denied('select public.prepare_account_deletion($1)', [users.customer])

      await db.exec('reset role')
      const leaver = '00000000-0000-4000-8000-0000000000f1', keeper = '00000000-0000-4000-8000-0000000000f2'
      await db.query("insert into auth.users(id,email) values($1,'leaver@example.test'),($2,'keeper@example.test')", [leaver, keeper])
      const booking = (who, status) => rows(`insert into public.bookings(user_id,hotel_place_id,hotel_name,room_key,room_name,price_per_night,check_in,check_out,nights,guests,total_price,guest_name,payment_status)
        values($1,'hotel-a','Hotel A','r','Room',1,'2099-01-01','2099-01-02',1,1,1,'Guest',$2) returning id`, [who, status])
      await booking(keeper, 'paid')
      const [{ id: cancelled }] = await booking(leaver, 'cancelled')
      await db.query("insert into public.mock_sepay_requests(user_id,request_key,booking_id,scenario) values($1,gen_random_uuid(),$2,'exact')", [leaver, cancelled])
      await db.query("insert into public.itineraries(user_id,duration,budget,people,transport,days) values($1,1,1,1,'walk','[]')", [leaver])
      await db.query("insert into public.notifications(user_id,kind,title,body) values($1,'k','t','b')", [leaver])

      // The Edge Function's service-role key carries no user.
      await db.query("select set_config('request.jwt.claim.sub','',false)")
      await db.exec('set role service_role')
      assert.deepEqual((await rows('select public.account_deletion_blockers($1) as b', [keeper]))[0].b, ['booking-record'])
      await assert.rejects(db.query('select public.prepare_account_deletion($1)', [keeper]), /account-has-records/)
      await db.query('select public.prepare_account_deletion($1)', [leaver])
      await db.exec('reset role')
      // What auth.admin.deleteUser does: no foreign key may stop it, and nothing of theirs remains.
      await db.query('delete from auth.users where id=$1', [leaver])
      for (const table of ['bookings', 'itineraries', 'notifications', 'mock_sepay_requests']) {
        assert.equal((await rows(`select count(*)::int as n from public.${table} where user_id=$1`, [leaver]))[0].n, 0, table)
      }
      assert.equal((await rows('select count(*)::int as n from public.bookings where user_id=$1', [keeper]))[0].n, 1, 'a refused account keeps its records')

      // Hosted Supabase grants the API roles access to storage.objects; RLS decides.
      await db.exec('grant select, insert, delete on storage.objects to authenticated')
      await as('customer')
      await db.query("insert into storage.objects(bucket_id,name) values('avatars',$1)", [`${users.customer}/avatar-1.webp`])
      await denied("insert into storage.objects(bucket_id,name) values('avatars',$1)", [`${users.stranger}/avatar-1.webp`])
      await denied("insert into storage.objects(bucket_id,name) values('avatars',$1)", [`${users.customer}/../x.webp`])
    })

    await t.test('community: only the author or an admin removes a post', async () => {
      await as('customer')
      const [{ id: post }] = await rows("insert into public.community_posts(author_name,body,place_name,address,lat,lng) values('An','Hello','Quan A','1 Pho',21,105) returning id")
      await as(null)
      await denied("insert into public.community_posts(user_id,author_name,body,place_name,address,lat,lng) values($1,'An','x','Quan','1 Pho',21,105)", [users.customer])
      await as('stranger')
      assert.equal((await rows('delete from public.community_posts where id=$1 returning id', [post])).length, 0)
      assert.equal((await rows("update public.community_posts set body='hacked' where id=$1 returning id", [post])).length, 0)
      await denied("insert into public.community_posts(user_id,author_name,body,place_name,address,lat,lng) values($1,'An','x','Quan','1 Pho',21,105)", [users.customer])
      await as('admin')
      assert.equal((await rows('delete from public.community_posts where id=$1 returning id', [post])).length, 1)
    })

    await t.test('content reports: once per account, never on your own content, resolved only by an admin', async () => {
      await db.exec('reset role')
      const [{ id: post }] = await rows("insert into public.community_posts(user_id,author_name,body,place_name,address,lat,lng) values($1,'An','spam spam','Quan','1 Pho',21,105) returning id", [users.customer])
      const [{ id: review }] = await rows("insert into public.place_reviews(place_id,user_id,rating,comment,author_name) values('place-x',$1,1,'rude words','An') returning id", [users.customer])
      const report = async (kind, id, reason = 'spam', note = null) => (await rows('select public.report_content($1,$2,$3,$4) as r', [kind, id, reason, note]))[0].r

      await as(null)
      await denied("select public.report_content('community_post',$1,'spam',null)", [post])
      await as('customer')
      assert.equal(await report('community_post', post), 'own')
      await as('stranger')
      assert.equal(await report('community_post', post), 'ok')
      assert.equal(await report('community_post', post, 'offensive'), 'duplicate')
      assert.equal(await report('community_post', '00000000-0000-4000-8000-000000000999'), 'not_found')
      assert.equal(await report('community_post', post, 'not-a-reason'), 'invalid')
      assert.equal(await report('place_review', review, 'offensive', 'insults the owner'), 'ok')
      await denied("insert into public.content_reports(reporter,target_kind,target_id,reason) values($1,'community_post',$2,'spam')", [users.stranger, post])
      await denied("update public.content_reports set status='dismissed'")
      await denied('delete from public.content_reports')
      assert.equal((await rows('select id from public.content_reports')).length, 2, 'a reporter sees their own reports')
      await as('owner')
      assert.equal(await report('community_post', post), 'ok')
      assert.equal((await rows('select id from public.content_reports')).length, 1, 'and nobody else\'s')

      await as('admin')
      const open = await rows('select target_kind, reports, preview from public.admin_open_reports()')
      assert.deepEqual(open.map((r) => [r.target_kind, Number(r.reports)]), [['community_post', 2], ['place_review', 1]])
      assert.match(open[0].preview, /spam spam/)
      const hidden = (await rows("select public.admin_resolve_report('place_review',$1,'remove','abusive') as r", [review]))[0].r
      assert.equal(hidden.resolved, 1)
      await rows("select public.admin_resolve_report('community_post',$1,'dismiss',null)", [post])
      assert.deepEqual(await rows('select * from public.admin_open_reports()'), [])
      await db.exec('reset role')
      assert.deepEqual(await rows('select hidden, hidden_note from public.place_reviews where id=$1', [review]), [{ hidden: true, hidden_note: 'abusive' }])
      assert.equal((await rows('select id from public.community_posts where id=$1', [post])).length, 1, 'dismissing keeps the post')
      assert.equal((await rows("select action from public.admin_audit where action like 'report_%'")).length, 2, 'both outcomes are logged')
      await as('stranger')
      assert.equal(await report('place_review', review), 'not_found', 'a hidden review cannot be reported again')
    })

    await t.test('tour payments: payable once confirmed, settled by the SePay processor, refunds owed on cancellation', async () => {
      await db.exec('reset role')
      await db.query('update public.tour_operators set terms_version=2 where id=$1', [operator]) // an operator signed up before FoodTrip collected
      const [{ id: tour }] = await rows("insert into public.tours(operator_id,title,destination,description,meeting_point,published) values($1,'Food tour','Hà Nội','Ăn phố cổ Hà Nội buổi tối cùng hướng dẫn viên','Hồ Hoàn Kiếm',true) returning id", [operator])
      const dep = async (days) => (await rows("insert into public.tour_departures(tour_id,starts_at,ends_at,capacity,price) values($1,now()+make_interval(days=>$2),now()+make_interval(days=>$2,hours=>4),10,500000) returning id", [tour, days]))[0].id
      const reserve = async (departure) => (await rows("insert into public.tour_reservations(departure_id,user_id,request_key,seats,guest_name,phone,total_price) values($1,$2,gen_random_uuid(),2,'An','0900000000',1000000) returning id, payment_code", [departure, users.customer]))[0]
      const far = await reserve(await dep(10))
      const near = await reserve(await dep(1))
      assert.match(far.payment_code, /^FT[0-9A-F]{10}$/)
      assert.notEqual(far.payment_code, near.payment_code)
      const transfer = (id, code, amount) => rows("select public.apply_sepay_transfer($1::jsonb,'VA-1',false) as r",
        [JSON.stringify({ id, transferAmount: amount, transferType: 'in', content: `CK ${code}`, accountNumber: 'MAIN', subAccount: 'VA-1' })]).then((x) => x[0].r)

      assert.equal((await transfer(9001, far.payment_code, 1000000)).outcome, 'not-pending', 'a request not yet confirmed cannot be paid')
      await as('tourOwner')
      await rows("select public.tour_set_reservation($1,'confirmed','')", [far.id])
      await rows("select public.tour_set_reservation($1,'confirmed','')", [near.id])
      await db.exec('reset role')
      assert.equal((await transfer(9006, far.payment_code, 1000000)).outcome, 'offline-tour', 'an operator on the old terms is not paid through FoodTrip')
      // Moving to FoodTrip collecting takes the owner: payout account, then terms version 3.
      await as('tourManager')
      await denied("select public.tour_set_payout($1,'BIDV','1234567890','Food Tour Co')", [operator])
      await as('tourOwner')
      await assert.rejects(db.query("select public.tour_set_payout($1,'BIDV','12ab','Food Tour Co')", [operator]), /payout-account-invalid/)
      await rows("select public.tour_set_payout($1,'BIDV','1234567890','Food Tour Co')", [operator])
      assert.equal((await rows('select public.tour_collects_online($1) as on', [operator]))[0].on, false, 'still on version 2 terms')
      await rows('select public.tour_accept_terms($1,3)', [operator])
      assert.equal((await rows('select public.tour_collects_online($1) as on', [operator]))[0].on, true)
      await as('customer')
      assert.deepEqual(await rows('select * from public.tour_operator_payouts'), [], 'travellers never see the payout account')
      await db.exec('reset role')
      const part = await transfer(9002, far.payment_code, 400000)
      assert.deepEqual([part.outcome, part.kind], ['underpaid', 'tour'])
      assert.equal((await transfer(9003, far.payment_code, 600000)).outcome, 'paid')
      assert.equal((await transfer(9003, far.payment_code, 600000)).duplicate, true)
      assert.equal((await transfer(9004, far.payment_code, 1000000)).outcome, 'not-pending', 'a paid tour is not paid twice')
      assert.equal((await transfer(9005, near.payment_code, 1000000)).outcome, 'paid')
      const [paid] = await rows('select payment_status, payment_txn_ref from public.tour_reservations where id=$1', [far.id])
      assert.deepEqual(paid, { payment_status: 'paid', payment_txn_ref: 'SEPAY-9003' })
      assert.equal((await rows("select count(*)::int as n from public.notifications where kind='tour.paid'"))[0].n >= 2, true)

      await as('customer')
      await assert.rejects(db.query("select public.tour_set_reservation($1,'cancelled','',null,null,null)", [far.id]), /refund-account-required/)
      await assert.rejects(db.query("select public.tour_set_reservation($1,'cancelled','','BIDV','0123456789','An')", [near.id]), /paid-cancel-too-late/)
      await rows("select public.tour_set_reservation($1,'cancelled','Đổi kế hoạch','BIDV','0123456789','Nguyen An')", [far.id])
      await as('tourOwner')
      await rows("select public.tour_set_reservation($1,'cancelled','Huỷ do thời tiết')", [near.id])
      await db.exec('reset role')
      const owed = await rows('select id, refund_status, refund_amount::int as amount, refund_account from public.tour_reservations where id = any($1) order by refund_account nulls last', [[far.id, near.id]])
      assert.deepEqual(owed.map((r) => [r.refund_status, r.amount, r.refund_account]), [['pending', 1000000, '0123456789'], ['pending', 1000000, null]])

      await as('customer')
      await rows("select public.tour_set_refund_account($1,'VCB','9988776655','Nguyen An')", [near.id])
      await denied("select public.admin_complete_tour_refund_checked($1,'VCB123',(select x->>'refund_token' from jsonb_array_elements(public.admin_tour_refunds()) x where x->>'id'=($1::uuid)::text))", [near.id])
      await as('admin')
      await rows("select public.admin_complete_tour_refund_checked($1,'VCB123',(select x->>'refund_token' from jsonb_array_elements(public.admin_tour_refunds()) x where x->>'id'=($1::uuid)::text))", [near.id])
      await db.exec('reset role')
      assert.deepEqual(await rows('select payment_status, refund_status from public.tour_reservations where id=$1', [near.id]), [{ payment_status: 'refunded', refund_status: 'completed' }])
      assert.deepEqual(await rows('select id from public.tour_settleable($1, current_date)', [operator]), [], 'cancelled reservations are never settled')

      // Settlement: FoodTrip pays out what it collected, less commission on everything,
      // including a reservation the operator collected itself under the old terms.
      const past = (await rows("insert into public.tour_departures(tour_id,starts_at,ends_at,capacity,price) values($1,now()-interval '3 days',now()-interval '2 days',10,500000) returning id", [tour]))[0].id
      await rows("insert into public.tour_reservations(departure_id,user_id,request_key,seats,guest_name,phone,total_price,status,payment_status,payment_txn_ref) values($1,$2,gen_random_uuid(),2,'An','0900000000',1000000,'completed','paid','SEPAY-1'),($1,$3,gen_random_uuid(),2,'Binh','0900000001',1000000,'completed','unpaid',null)", [past, users.customer, users.stranger])
      await as('admin')
      const cand = (await rows('select public.admin_settlement_candidates() as c'))[0].c.tours.find((x) => x.operator_id === operator)
      assert.deepEqual([cand.gross, cand.paid, cand.commission, cand.net, cand.bank.account_number], [2000000, 1000000, 200000, 800000, '1234567890'])
      const [{ id: settlement }] = await rows("select public.admin_create_settlement('tour',$1,current_date) as id", [operator])
      await db.exec('reset role')
      assert.deepEqual(await rows('select gross::int, commission::int, net::int from public.settlements where id=$1', [settlement]), [{ gross: 2000000, commission: 200000, net: 800000 }])
    })

    await t.test('partner teams are told about their roles, assignments and tomorrow', async () => {
      await db.exec('reset role')
      const kinds = async (who, kind) => (await rows('select title, link from public.notifications where user_id=$1 and kind=$2 order by created_at', [users[who], kind]))
      // Membership: staff, manager and guide were added at setup; owners are not (their approval says so).
      assert.equal((await kinds('staff', 'team.added')).length, 1)
      assert.match((await kinds('guide', 'team.added'))[0].link, /view=guide/)
      assert.match((await kinds('tourManager', 'team.added'))[0].link, /operator=/)
      assert.equal((await kinds('owner', 'team.added')).length, 0)

      // Guide assignment: a new departure with a guide, then a hand-over to nobody.
      const [{ id: tour }] = await rows("select id from public.tours where operator_id=$1 limit 1", [operator])
      const [{ id: tomorrow }] = await rows("insert into public.tour_departures(tour_id,starts_at,ends_at,capacity,price,guide_id) values($1,((now() at time zone 'Asia/Ho_Chi_Minh')::date + 1 + time '09:00') at time zone 'Asia/Ho_Chi_Minh',((now() at time zone 'Asia/Ho_Chi_Minh')::date + 1 + time '13:00') at time zone 'Asia/Ho_Chi_Minh',10,500000,$2) returning id", [tour, users.guide])
      assert.equal((await kinds('guide', 'guide.assigned')).length, 1)
      await rows("insert into public.tour_reservations(departure_id,user_id,request_key,seats,guest_name,phone,total_price,status) values($1,$2,gen_random_uuid(),3,'Chi','0900000002',1500000,'confirmed')", [tomorrow, users.customer])
      await as('guide')
      const [{ m }] = await rows('select public.tour_guide_manifest() as m')
      const group = m.find((d) => d.id === tomorrow)
      assert.equal(group.operator_name, 'Operator A', 'the guide sees whose group it is')
      assert.deepEqual(group.guests, [{ name: 'Chi', seats: 3, children: 0, infants: 0, lodging: null, single_rooms: 0 }])
      assert.ok(!JSON.stringify(m).includes('0900000002'), 'and no guest phone')
      await db.exec('reset role')

      // Morning briefing: the guide's group, then (after unassigning) the operator's warning.
      await rows('select public.send_team_reminders()')
      await rows('select public.send_team_reminders()')
      const brief = await kinds('guide', 'reminder.guide')
      assert.equal(brief.length, 1, 'sent once')
      await rows('update public.tour_departures set guide_id=null where id=$1', [tomorrow])
      assert.equal((await kinds('guide', 'guide.unassigned')).length, 1)
      await rows('select public.send_team_reminders()')
      assert.equal((await kinds('tourManager', 'reminder.unassigned')).length, 1)
      assert.equal((await kinds('guide', 'reminder.unassigned')).length, 0, 'guides are not operator managers')

      // Removal is announced too.
      await rows('delete from public.property_managers where property_id=$1 and user_id=$2', [property, users.staff])
      assert.equal((await kinds('staff', 'team.removed')).length, 1)
      // Nobody can call the briefing job through the API.
      await as('owner')
      await denied('select public.send_team_reminders()')
    })

    await t.test('tour pricing: lodging standards, child rate and single rooms, priced by the server', async () => {
      await db.exec('reset role')
      const [{ id: tour }] = await rows("select id from public.tours where operator_id=$1 limit 1", [operator])
      // Only the operator's owner or manager sets pricing; a guide or a stranger cannot.
      const pricing = JSON.stringify({ tour_code: 'MT-2N1D', child_price_pct: 75, child_age_min: 4, child_age_max: 11, lodging: '1 đêm Cần Thơ',
        lodging_options: [{ name: 'Khách sạn 3 sao', extra: 0, single: 250000 }, { name: 'Khách sạn 4 sao', extra: 200000, single: 400000 }, { name: 'x' }] })
      for (const who of ['guide', 'customer', 'owner']) { await as(who); await denied('select public.tour_update_pricing($1,$2::jsonb)', [tour, pricing]) }
      await as('tourManager')
      await rows('select public.tour_update_pricing($1,$2::jsonb)', [tour, pricing])
      await db.exec('reset role')
      assert.deepEqual(await rows('select tour_code, child_price_pct, jsonb_array_length(lodging_options) as n from public.tours where id=$1', [tour]),
        [{ tour_code: 'MT-2N1D', child_price_pct: 75, n: 2 }], 'a one-letter standard is dropped')

      // Daily departures: 5 days, weekends skipped or not, no duplicates on a second run.
      await as('tourManager')
      const from = (await rows("select ((now() at time zone 'Asia/Ho_Chi_Minh')::date + 30)::text as d"))[0].d
      const to = (await rows("select ((now() at time zone 'Asia/Ho_Chi_Minh')::date + 34)::text as d"))[0].d
      const [{ n }] = await rows("select public.tour_create_daily_departures($1,$2::date,$3::date,'07:00',2040,25,1600000,null,null) as n", [tour, from, to])
      assert.equal(n, 5)
      assert.equal((await rows("select public.tour_create_daily_departures($1,$2::date,$3::date,'07:00',2040,25,1600000,null,null) as n", [tour, from, to]))[0].n, 0)
      await as('guide')
      await denied("select public.tour_create_daily_departures($1,$2::date,$3::date,'09:00',60,5,100000,null,null)", [tour, from, to])
      await db.exec('reset role')
      const [{ id: dep }] = await rows("select id from public.tour_departures where tour_id=$1 and (starts_at at time zone 'Asia/Ho_Chi_Minh')::date = $2::date and capacity = 25", [tour, from])

      // The Mekong example: 2 adults + 1 child + 1 infant, 4-star, 1 single room.
      await as('customer')
      const total = 2 * 1800000 + 1350000 + 400000
      const [{ q }] = await rows('select public.tour_party_price($1,2,1,1,1,1) as q', [dep])
      assert.equal(Number(q.total), total)
      await assert.rejects(db.query("select public.tour_reserve_party($1,2,1,1,1,1,'An','0900000003',gen_random_uuid(),$2)", [dep, total - 1]), /price-changed/)
      await assert.rejects(db.query("select public.tour_reserve_party($1,2,1,1,null,0,'An','0900000003',gen_random_uuid(),$2)", [dep, total]), /lodging-required/)
      await assert.rejects(db.query("select public.tour_reserve_party($1,1,0,2,0,0,'An','0900000003',gen_random_uuid(),1600000)", [dep]), /too-many-infants/)
      const [{ id: res }] = await rows("select public.tour_reserve_party($1,2,1,1,1,1,'An','0900000003',gen_random_uuid(),$2) as id", [dep, total])
      await db.exec('reset role')
      assert.deepEqual(await rows('select seats, adults, children, infants, lodging_option, single_rooms, total_price::bigint as total from public.tour_reservations where id=$1', [res]),
        [{ seats: 3, adults: 2, children: 1, infants: 1, lodging_option: 'Khách sạn 4 sao', single_rooms: 1, total }])
      // The old entry point still works: adults only, first standard.
      await as('stranger')
      const [{ id: old }] = await rows("select public.tour_reserve($1,2,'Binh','0900000004',gen_random_uuid(),3200000) as id", [dep])
      await db.exec('reset role')
      assert.deepEqual(await rows('select lodging_option, total_price::bigint as total from public.tour_reservations where id=$1', [old]), [{ lodging_option: 'Khách sạn 3 sao', total: 3200000 }])
      // Travellers read the pricing on the tour page.
      await as(null)
      const [{ detail }] = await rows('select public.tour_detail($1) as detail', [tour])
      assert.equal(detail.pricing.lodging_options.length, 2)
    })

    await t.test('community feed: published tours with a departure ahead, stamped when published, readable by guests', async () => {
      await db.exec('reset role')
      const [{ id: tour }] = await rows("select id from public.tours where operator_id=$1 and published limit 1", [operator])
      // Hiding and publishing again stamps a new publication time. (The fixture
      // tour has no page content, so the publish checklist is set aside here.)
      await db.exec('alter table public.tours disable trigger tours_publish_guard')
      await rows('update public.tours set published = false where id=$1', [tour])
      await rows('update public.tours set published = true where id=$1', [tour])
      const [{ fresh }] = await rows("select published_at > now() - interval '1 minute' as fresh from public.tours where id=$1", [tour])
      assert.equal(fresh, true)
      await as(null)
      const [{ feed }] = await rows("select public.community_tour_feed(null, null, 30, '') as feed")
      const entry = feed.find((x) => x.id === tour)
      assert.ok(entry, 'a guest sees the published tour')
      assert.ok(entry.from_price > 0 && entry.next_departure, 'with its price and next departure')
      // Older-than cursor: nothing published after the first entry comes back.
      const [{ older }] = await rows('select public.community_tour_feed($1::timestamptz, $2::uuid, 30, \'\') as older', [feed[0].created_at, feed[0].id])
      assert.ok(older.every((x) => x.id !== feed[0].id))
      // A hidden tour leaves the feed.
      await db.exec('reset role')
      await rows('update public.tours set published = false where id=$1', [tour])
      await as(null)
      const [{ after }] = await rows("select public.community_tour_feed(null, null, 30, '') as after")
      assert.ok(after.every((x) => x.id !== tour))
      await db.exec('reset role')
      await rows('update public.tours set published = true where id=$1', [tour])
      await db.exec('alter table public.tours enable trigger tours_publish_guard')
    })

    await t.test('assistant chat history: the owner only, the latest 30, gone with the account', async () => {
      const state = { messages: [{ from: 'user', text: 'giữ phòng bao lâu' }], trip: null, pending: null }
      await as('customer')
      const [{ id }] = await rows("insert into public.assistant_conversations(title, state) values('giữ phòng bao lâu', $1) returning id, user_id", [state])
      assert.equal((await rows('select user_id from public.assistant_conversations where id=$1', [id]))[0].user_id, users.customer)
      // Nobody else reads, changes, deletes or plants one in another account.
      for (const who of [null, 'stranger', 'admin']) {
        await as(who)
        if (who === null) await denied('select id from public.assistant_conversations')
        else {
          assert.equal((await rows('select id from public.assistant_conversations where id=$1', [id])).length, 0, who)
          assert.equal((await rows("update public.assistant_conversations set title='x' where id=$1 returning id", [id])).length, 0)
          assert.equal((await rows('delete from public.assistant_conversations where id=$1 returning id', [id])).length, 0)
        }
      }
      await as('stranger')
      await denied("insert into public.assistant_conversations(user_id, title, state) values($1, 't', '{}')", [users.customer])
      // The owner cannot hand it to someone else either.
      await as('customer')
      await rows('update public.assistant_conversations set user_id=$2 where id=$1', [id, users.stranger])
      assert.equal((await rows('select user_id from public.assistant_conversations where id=$1', [id]))[0].user_id, users.customer)
      // Only the 30 most recent are kept.
      for (let i = 0; i < 31; i++) await rows("insert into public.assistant_conversations(title, state) values($1, '{}')", [`q${i}`])
      const kept = await rows('select title from public.assistant_conversations order by updated_at desc')
      assert.equal(kept.length, 30)
      assert.ok(!kept.some((k) => k.title === 'giữ phòng bao lâu'), 'the oldest was dropped')
      // Deleting the account deletes the history.
      await db.exec('reset role')
      const leaving = '00000000-0000-4000-8000-0000000000ee'
      await rows("insert into auth.users(id,email) values($1,'leaving@example.test')", [leaving])
      const [{ id: other }] = await rows("insert into public.assistant_conversations(user_id, title, state) values($1, 't', '{}') returning id", [leaving])
      await rows('delete from auth.users where id=$1', [leaving])
      assert.equal((await rows('select id from public.assistant_conversations where id=$1', [other])).length, 0)
    })

    await t.test('an admin with two-step sign-in is an admin only in a session that passed it', async () => {
      await as('admin')
      assert.equal((await rows('select public.is_admin() as a'))[0].a, true, 'no factor yet: admin as before')
      const security = (await rows('select public.admin_security_overview() as s'))[0].s
      assert.equal(security.tables_without_rls.length, 0)
      assert.ok(security.admins.some((a) => a.email === 'admin@example.test' && a.mfa === false))
      await db.exec('reset role')
      await rows("insert into auth.mfa_factors(user_id, status) values($1, 'verified')", [users.admin])
      await as('admin')
      assert.equal((await rows('select public.is_admin() as a'))[0].a, false, 'password alone (aal1) is not enough any more')
      await denied('select public.admin_security_overview()')
      assert.equal((await rows('select count(*)::int as n from public.bookings')).length, 1)
      await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ aal: 'aal2' })])
      assert.equal((await rows('select public.is_admin() as a'))[0].a, true, 'after the code (aal2) the admin is back')
      assert.equal((await rows('select public.admin_security_overview() as s'))[0].s.admins.find((a) => a.email === 'admin@example.test').mfa, true)
      // An unverified factor (enrolment not finished) changes nothing for another account.
      await db.exec('reset role')
      await db.query("select set_config('request.jwt.claims', '', false)")
      await rows("insert into auth.mfa_factors(user_id, status) values($1, 'unverified')", [users.customer])
      await rows('delete from auth.mfa_factors where user_id=$1', [users.admin])
    })

    await t.test('admin manages tour operators: team with emails, always one owner, suspend hides tours and restore brings them back', async () => {
      await as('admin')
      const listed = (await rows('select public.admin_list_tour_operators() as l'))[0].l.find((o) => o.id === operator)
      assert.deepEqual(listed.members.map((m) => [m.email, m.role]),
        [['tourOwner@example.test', 'owner'], ['tourManager@example.test', 'manager'], ['guide@example.test', 'guide']])

      // Add, promote and remove a member; an unknown email or role is refused.
      await rows("select public.admin_set_tour_member($1,'STRANGER@example.test','guide')", [operator])
      await rows("select public.admin_set_tour_member($1,'stranger@example.test','owner')", [operator])
      await db.exec('reset role')
      assert.equal((await rows('select role from public.tour_members where operator_id=$1 and user_id=$2', [operator, users.stranger]))[0].role, 'owner')
      await as('admin')
      await rows("select public.admin_set_tour_member($1,'stranger@example.test','none')", [operator])
      await assert.rejects(db.query("select public.admin_set_tour_member($1,'nobody@example.test','guide')", [operator]), /user-not-found/)
      await assert.rejects(db.query("select public.admin_set_tour_member($1,'guide@example.test','boss')", [operator]), /bad-role/)
      // The only owner can be neither removed nor demoted.
      await assert.rejects(db.query("select public.admin_set_tour_member($1,'tourOwner@example.test','none')", [operator]), /last-owner/)
      await assert.rejects(db.query("select public.admin_set_tour_member($1,'tourOwner@example.test','manager')", [operator]), /last-owner/)
      // Pending applications are reviewed, not staffed or suspended.
      await db.exec('reset role')
      const [{ id: pending }] = await rows("insert into public.tour_operators(applicant_id,name,contact) values($1,'Pending Co','0900000009') returning id", [users.stranger])
      await as('admin')
      await assert.rejects(db.query("select public.admin_set_tour_member($1,'guide@example.test','guide')", [pending]), /operator-not-approved/)
      await assert.rejects(db.query("select public.admin_set_tour_operator_active($1,false,'Vi phạm')", [pending]), /operator-not-approved/)

      // Suspend: a reason is required; published tours are hidden and cannot be republished.
      await db.exec('reset role')
      // Fill in what publishing needs, as a tour published from the portal has.
      await rows("update public.tour_operators set description=repeat('Đơn vị tổ chức tour ẩm thực. ', 2), terms_accepted_at=now() where id=$1", [operator])
      await rows(`update public.tours set gallery=array['https://example.test/1.jpg','https://example.test/2.jpg','https://example.test/3.jpg'],
        summary=repeat('Ăn phố cổ buổi tối. ', 3), schedule='[{"title":"Phố cổ"}]', includes=array['Món ăn'], cancel_policy='Huỷ trước 24 giờ' where operator_id=$1`, [operator])
      const [{ id: second }] = await rows("insert into public.tours(operator_id,title,destination,description,meeting_point) values($1,'Second tour','Hà Nội','Ăn sáng phố cổ Hà Nội cùng hướng dẫn viên','Hồ Hoàn Kiếm') returning id", [operator])
      await rows("insert into public.tour_departures(tour_id,starts_at,ends_at,capacity,price) values($1,now()+interval '20 days',now()+interval '20 days 4 hours',10,500000)", [second])
      await rows(`update public.tours set gallery=array['https://example.test/1.jpg','https://example.test/2.jpg','https://example.test/3.jpg'],
        summary=repeat('Ăn sáng phố cổ. ', 3), schedule='[{"title":"Phố cổ"}]', includes=array['Món ăn'], cancel_policy='Huỷ trước 24 giờ' where id=$1`, [second])
      await rows('update public.tours set published=true where id=$1', [second])
      const live = (await rows('select id from public.tours where operator_id=$1 and published order by id', [operator])).map((r) => r.id)
      const ready = (await rows("select id from public.tours t where operator_id=$1 and published and not exists (select 1 from jsonb_each(public.tour_readiness_internal(t.id)) where value='false'::jsonb) order by id", [operator])).map((r) => r.id)
      assert.ok(ready.length > 1, 'the operator has published tours ready to sell')
      const [{ id: dep }] = await rows('select d.id from public.tour_departures d where d.tour_id=any($1) and d.starts_at > now() limit 1', [ready])
      await as('admin')
      await assert.rejects(db.query("select public.admin_set_tour_operator_active($1,false,'x')", [operator]), /note-required/)
      await rows("select public.admin_set_tour_operator_active($1,false,'Khách phản ánh sai lịch trình')", [operator])
      await db.exec('reset role')
      assert.equal((await rows('select count(*)::int as n from public.tours where operator_id=$1 and published', [operator]))[0].n, 0)
      const [op] = await rows('select suspended_at is not null as s, suspension_note, suspended_tours from public.tour_operators where id=$1', [operator])
      assert.deepEqual([op.s, op.suspension_note, [...op.suspended_tours].sort()], [true, 'Khách phản ánh sai lịch trình', live])
      await assert.rejects(db.query('update public.tours set published=true where id=$1', [live[0]]), /operator-suspended/)
      assert.equal((await rows("select count(*)::int as n from public.notifications where user_id=$1 and kind='operator.suspended'", [users.tourOwner]))[0].n, 1)
      // No new reservation while suspended; the owner still sees the operator and its team.
      await as('customer')
      await assert.rejects(db.query("select public.tour_reserve_party($1,1,0,0,null,0,'An','0900000003',gen_random_uuid(),1)", [dep]))
      await as('tourOwner')
      assert.equal((await rows('select id from public.tour_operators where id=$1', [operator])).length, 1)
      await denied("update public.tour_operators set suspended_at=null where id=$1", [operator])

      // Restore: the hidden tours are published again if still ready (one is
      // emptied meanwhile and stays hidden), and the owner is told.
      await db.exec('reset role')
      const [blank] = ready
      await rows("update public.tours set summary='' where id=$1", [blank])
      await as('admin')
      await rows("select public.admin_set_tour_operator_active($1,true,'')", [operator])
      await db.exec('reset role')
      assert.deepEqual((await rows('select id from public.tours where operator_id=$1 and published order by id', [operator])).map((r) => r.id), ready.filter((id) => id !== blank))
      assert.equal((await rows('select published from public.tours where id=$1', [blank]))[0].published, false)
      const [back] = await rows('select suspended_at, suspension_note, suspended_tours from public.tour_operators where id=$1', [operator])
      assert.deepEqual([back.suspended_at, back.suspension_note, back.suspended_tours], [null, null, []])
      assert.equal((await rows("select count(*)::int as n from public.notifications where user_id=$1 and kind='operator.restored'", [users.tourOwner]))[0].n, 1)
    })

    await t.test('rooms: pay now or pay at the hotel, as the property offers; settlement nets both ways', async () => {
      await db.exec('reset role')
      await db.exec('alter table public.properties disable trigger properties_go_live')
      await db.query('update public.properties set inventory_enabled=true, active=true where id=$1', [property])
      await db.exec('alter table public.properties enable trigger properties_go_live')
      const [{ id: room }] = await rows("insert into public.room_inventory(property_id,name,capacity,quantity,nightly_price) values($1,'Deluxe',2,5,500000) returning id", [property])
      const [{ today }] = await rows("select (now() at time zone 'Asia/Ho_Chi_Minh')::date::text as today")
      const [{ tomorrow }] = await rows("select ((now() at time zone 'Asia/Ho_Chi_Minh')::date + 1)::text as tomorrow")
      const reserve = (method, name = 'Lan') => rows('select * from public.reserve_partner_room($1,$2,$3,1,$4,$5,$6,$7,gen_random_uuid(),$8)', [room, today, tomorrow, name, '0901234567', '', 500000, method]).then((x) => x[0])
      const transfer = (id, code) => rows("select public.apply_sepay_transfer($1::jsonb,'VA-1',false) as r",
        [JSON.stringify({ id, transferAmount: 500000, transferType: 'in', content: `CK ${code}`, accountNumber: 'MAIN', subAccount: 'VA-1' })]).then((x) => x[0].r)

      await as('customer')
      await assert.rejects(reserve('at_property'), /payment-method-unavailable/, 'a property offers pay-at-hotel only once it says so')
      const online = await reserve('online')
      assert.equal(online.payment_method, 'online')
      for (const who of ['staff', 'otherOwner', 'customer']) { await as(who); await denied('select public.manager_set_payment_options($1,true,true)', [property]) }
      await as('owner')
      await assert.rejects(db.query('select public.manager_set_payment_options($1,false,false)', [property]), /payment-option-required/)
      await rows('select public.manager_set_payment_options($1,true,true)', [property])
      await as('customer')
      const quote = (await rows('select public.hotel_room_quote($1,$2,$3,1) as q', ['hotel-a', today, tomorrow]))[0].q
      assert.deepEqual(quote.payment, { online: true, at_property: true })
      const later = await reserve('at_property')
      assert.deepEqual([later.payment_method, later.payment_status, later.fulfillment_status], ['at_property', 'pending', 'awaiting'])
      await assert.rejects(db.query("update public.bookings set payment_status='cancelled' where id=$1", [later.id]), /payment status/, 'cancelling goes through the RPC that tells the hotel')
      await assert.rejects(db.query("update public.bookings set payment_method='online' where id=$1", [later.id]), /cannot be changed/)

      await db.exec('reset role')
      assert.equal((await transfer(9101, later.payment_code)).outcome, 'pay-at-property', 'FoodTrip never takes the money for a pay-at-hotel stay')
      assert.equal((await transfer(9102, online.payment_code)).outcome, 'paid')
      await db.query("update public.bookings set created_at=now()-interval '2 hours' where id = any($1)", [[later.id]])
      await rows('select public.expire_unpaid_bookings()')
      assert.equal((await rows('select payment_status from public.bookings where id=$1', [later.id]))[0].payment_status, 'pending', 'it holds the room until the stay')
      assert.equal((await rows("select count(*)::int as n from public.notifications where kind='booking.new' and ref=$1", [later.id]))[0].n, 1, 'the hotel hears of it at once')

      await as('owner')
      for (const b of [later, online]) {
        await rows("select public.manager_set_fulfillment($1,'confirmed','')", [b.id])
        await rows("select public.manager_set_fulfillment($1,'checked_in','')", [b.id])
        await rows("select public.manager_set_fulfillment($1,'completed','')", [b.id])
      }
      await db.exec('reset role')
      assert.deepEqual(await rows('select payment_status, payment_provider from public.bookings where id=$1', [later.id]), [{ payment_status: 'paid', payment_provider: 'property' }], 'checking in records the payment at the desk')

      // A second pay-at-hotel guest cancels for free; the hotel is told.
      await as('customer')
      const cancelled = await reserve('at_property', 'Minh')
      const q = (await rows('select public.booking_refund_quote($1) as q', [cancelled.id]))[0].q
      assert.deepEqual([q.can_cancel, q.refund_amount, q.pay_at_property], [true, 0, true])
      await rows("select public.guest_cancel_booking($1,'Đổi lịch')", [cancelled.id])
      await db.exec('reset role')
      assert.deepEqual(await rows('select payment_status, fulfillment_status from public.bookings where id=$1', [cancelled.id]), [{ payment_status: 'cancelled', fulfillment_status: 'guest_cancelled' }])
      assert.equal((await rows("select count(*)::int as n from public.notifications where kind='booking.guest_cancelled' and ref=$1", [cancelled.id]))[0].n, 1)

      // Settlement: the stays are over (dates moved back past the inventory guard).
      await db.exec('alter table public.bookings disable trigger zz_inventory_booking')
      await db.query("update public.bookings set check_in=check_in-2, check_out=check_out-2 where id = any($1)", [[later.id, online.id]])
      await db.exec('alter table public.bookings enable trigger zz_inventory_booking')
      await as('admin')
      const cand = (await rows('select public.admin_settlement_candidates() as c'))[0].c.stays.find((x) => x.property_id === property)
      const commission = Math.round(1000000 * Number(cand.pct) / 100)
      assert.deepEqual([cand.count, cand.gross, cand.paid, cand.commission, cand.net], [2, 1000000, 500000, commission, 500000 - commission])
      const [{ id: settlement }] = await rows("select public.admin_create_settlement('stay',$1,current_date) as id", [property])
      await as('owner')
      const statement = (await rows('select public.property_statement($1) as s', [property]))[0].s
      assert.deepEqual(statement.payment, { online: true, at_property: true })
      assert.equal(statement.unsettled.count, 0)
      await db.exec('reset role')
      assert.deepEqual(await rows('select gross::int, net::int from public.settlements where id=$1', [settlement]), [{ gross: 1000000, net: 500000 - commission }])
    })

    await t.test('tours: the traveller pays FoodTrip online or the operator directly, as the operator allows', async () => {
      await db.exec('reset role')
      await db.query("update public.tour_operators set status='approved', terms_version=3, pay_online=true, pay_direct=true where id=$1", [operator])
      const [{ id: tour }] = await rows("insert into public.tours(operator_id,title,destination,description,meeting_point,published) values($1,'Night food tour','Huế','Ăn đêm xứ Huế cùng hướng dẫn viên địa phương','Cầu Trường Tiền',true) returning id", [operator])
      const [{ id: departure }] = await rows("insert into public.tour_departures(tour_id,starts_at,ends_at,capacity,price) values($1,now()+interval '10 days',now()+interval '10 days 4 hours',10,400000) returning id", [tour])
      const [res] = await rows("insert into public.tour_reservations(departure_id,user_id,request_key,seats,guest_name,phone,total_price) values($1,$2,gen_random_uuid(),2,'An','0900000000',800000) returning id, payment_code", [departure, users.customer])
      const transfer = (id) => rows("select public.apply_sepay_transfer($1::jsonb,'VA-1',false) as r",
        [JSON.stringify({ id, transferAmount: 800000, transferType: 'in', content: `CK ${res.payment_code}`, accountNumber: 'MAIN', subAccount: 'VA-1' })]).then((x) => x[0].r)

      for (const who of ['tourManager', 'guide', 'customer']) { await as(who); await denied('select public.tour_set_payment_options($1,true,false)', [operator]) }
      await as('tourOwner')
      await rows('select public.tour_set_payment_options($1,true,false)', [operator])
      await as('stranger')
      await denied("select public.tour_choose_payment($1,'online')", [res.id])
      await as('customer')
      await assert.rejects(db.query("select public.tour_choose_payment($1,'direct')", [res.id]), /payment-method-unavailable/)
      await as('tourOwner')
      await rows('select public.tour_set_payment_options($1,true,true)', [operator])
      await rows("select public.tour_set_reservation($1,'confirmed','')", [res.id])
      await as('customer')
      await rows("select public.tour_choose_payment($1,'direct')", [res.id])
      const mine = (await rows('select public.tour_my_reservations() as r'))[0].r.find((r) => r.id === res.id)
      assert.deepEqual([mine.payment_method, mine.online_payment, mine.payment_options], ['direct', false, { online: true, direct: true }])
      await db.exec('reset role')
      assert.equal((await transfer(9201)).outcome, 'offline-tour', 'paying the operator directly means FoodTrip takes no transfer')
      await as('customer')
      await rows("select public.tour_choose_payment($1,'online')", [res.id])
      await db.exec('reset role')
      assert.equal((await transfer(9202)).outcome, 'paid')
      await as('customer')
      await assert.rejects(db.query("select public.tour_choose_payment($1,'direct')", [res.id]), /payment-locked/, 'once paid, the choice is fixed')

      // An operator FoodTrip cannot collect for only ever offers paying it directly.
      await db.exec('reset role')
      await db.query('update public.tour_operators set terms_version=2 where id=$1', [operator])
      assert.deepEqual((await rows('select public.tour_payment_options($1) as o', [operator]))[0].o, { online: false, direct: true })
      await db.query('update public.tour_operators set terms_version=3 where id=$1', [operator])
    })

    await t.test('bus tickets: seats on the map, a 15-minute hold, payment, cancellation and settlement', async () => {
      await db.exec('reset role')
      await as('otherOwner')
      const [{ id: busOp }] = await rows("select public.bus_apply('Xe Sao Việt','0912 345 678','Bến xe Mỹ Đình, Hà Nội',null,'') as id")
      await assert.rejects(db.query("select public.bus_apply('Again','0912345678','Bến xe Mỹ Đình',null,'')"), /application-pending/)
      const layout = { decks: 1, rows: 2, cols: 3, seats: [{ code: 'A1', deck: 0, row: 0, col: 0 }, { code: 'A2', deck: 0, row: 0, col: 2 }, { code: 'A3', deck: 0, row: 1, col: 0 }] }
      await denied('select public.bus_save_vehicle($1,null,$2,$3,$4::jsonb)', [busOp, 'Limousine', 'limousine', JSON.stringify(layout)])
      for (const who of ['owner', 'customer']) { await as(who); await denied("select public.admin_set_bus_operator($1,'approved','',10)", [busOp]) }
      await as('admin')
      await rows("select public.admin_set_bus_operator($1,'approved','',8)", [busOp])
      await as('otherOwner')
      await assert.rejects(db.query('select public.bus_save_vehicle($1,null,$2,$3,$4::jsonb)', [busOp, 'Bad', 'seat', JSON.stringify({ ...layout, seats: [layout.seats[0], { ...layout.seats[1], code: 'A1' }] })]), /invalid-layout/)
      const [{ id: vehicle }] = await rows('select public.bus_save_vehicle($1,null,$2,$3,$4::jsonb) as id', [busOp, 'Limousine 3', 'limousine', JSON.stringify(layout)])
      const [{ id: route }] = await rows('select public.bus_save_route($1,null,$2::jsonb) as id', [busOp, JSON.stringify({
        from_stop: 'hanoi', from_name: 'Hà Nội', to_stop: 'sapa', to_name: 'Sa Pa', pickup: 'Bến xe Mỹ Đình', dropoff: 'Bến xe Sa Pa',
        duration_minutes: 330, free_cancel_hours: 24, published: true })])
      const day = (await rows("select ((now() at time zone 'Asia/Ho_Chi_Minh')::date + 3)::text as d"))[0].d
      assert.equal((await rows("select public.bus_schedule_trips($1,$2,$3::date,$3::date,array['07:00','22:00'],300000) as n", [route, vehicle, day]))[0].n, 2)
      assert.equal((await rows("select public.bus_schedule_trips($1,$2,$3::date,$3::date,array['07:00'],300000) as n", [route, vehicle, day]))[0].n, 0, 'an existing departure is not doubled')
      await as('owner')
      await denied('select public.bus_operator_overview($1)', [busOp])
      await denied("select public.bus_schedule_trips($1,$2,$3::date,$3::date,array['09:00'],1)", [route, vehicle, day])

      await as(null)
      const found = (await rows("select public.bus_search('hanoi','sapa',$1::date) as r", [day]))[0].r.filter((t) => t.route.id === route)
      assert.equal(found.length, 2)
      const trip = found[0].id
      assert.deepEqual([found[0].seats_left, found[0].price, found[0].route.pickup], [3, 300000, 'Bến xe Mỹ Đình'])
      await assert.rejects(db.query("select public.bus_reserve($1,array['A1'],'An','0900000000','online',gen_random_uuid(),300000)", [trip]), /permission denied|login-required/)

      await as('customer')
      await assert.rejects(db.query("select public.bus_reserve($1,array['A1','A2'],'An','0900000000','online',gen_random_uuid(),300000)", [trip]), /price-changed/)
      await assert.rejects(db.query("select public.bus_reserve($1,array['Z9'],'An','0900000000','online',gen_random_uuid(),300000)", [trip]), /invalid-seats/)
      const key = '11111111-1111-4111-8111-111111111111'
      const held = (await rows("select public.bus_reserve($1,array['A2','A1'],'An','0900000000','online',$2,600000) as t", [trip, key]))[0].t
      assert.deepEqual([held.status, held.seats, held.payment_status], ['held', ['A1', 'A2'], 'unpaid'])
      assert.equal((await rows("select public.bus_reserve($1,array['A1','A2'],'An','0900000000','online',$2,600000) as t", [trip, key]))[0].t.id, held.id, 'a retry returns the same ticket')
      await as('stranger')
      await assert.rejects(db.query("select public.bus_reserve($1,array['A1'],'Bình','0900000001','direct',gen_random_uuid(),300000)", [trip]), /seat-taken/)
      await denied('select public.bus_ticket($1)', [held.id])
      const direct = (await rows("select public.bus_reserve($1,array['A3'],'Bình','0900000001','direct',gen_random_uuid(),300000) as t", [trip]))[0].t
      assert.equal(direct.status, 'confirmed', 'paying the operator confirms the seat at once')
      const detail = (await rows('select public.bus_trip_detail($1) as d', [trip]))[0].d
      assert.deepEqual([detail.taken, detail.seats_left], [['A1', 'A2', 'A3'], 0])
      assert.ok(!JSON.stringify(detail).includes('0900000000'), 'who holds a seat is not shown')

      // The hold runs out: seats come back; a late transfer takes them again while still free.
      await db.exec('reset role')
      await db.query("update public.bus_tickets set hold_until = now() - interval '1 minute' where id=$1", [held.id])
      await as(null)
      assert.deepEqual((await rows('select public.bus_trip_detail($1) as d', [trip]))[0].d.taken, ['A3'])
      await db.exec('reset role')
      const transfer = (id, amount, code) => rows("select public.apply_sepay_transfer($1::jsonb,'VA-1',false) as r",
        [JSON.stringify({ id, transferAmount: amount, transferType: 'in', content: `CK ${code}`, accountNumber: 'MAIN', subAccount: 'VA-1' })]).then((x) => x[0].r)
      assert.equal((await transfer(9301, 200000, held.payment_code)).outcome, 'underpaid')
      await as('customer')
      const partialQuote=(await rows('select public.bus_refund_quote($1) as q',[held.id]))[0].q
      assert.equal(partialQuote.cancellable,false);assert.equal(partialQuote.reason,'payment-in-progress')
      const partialResult=(await rows("select public.bus_cancel_ticket_checked($1,'No zero refund',null,null,null,$2) as k",[held.id,partialQuote.quote_token]))[0].k
      assert.equal(partialResult.status,'expired','already expired partial hold stays unchanged')
      await db.exec('reset role')
      const paid = await transfer(9302, 400000, held.payment_code)
      assert.deepEqual([paid.outcome, paid.kind], ['paid', 'bus'])
      assert.equal((await transfer(9303, 300000, direct.payment_code)).outcome, 'pay-operator')
      await as('customer')
      const ticket = (await rows('select public.bus_ticket($1) as t', [held.id]))[0].t
      assert.deepEqual([ticket.status, ticket.payment_status], ['confirmed', 'paid'])
      const reviewedQuote=(await rows('select public.bus_refund_quote($1) as q',[held.id]))[0].q
      await assert.rejects(rows("select public.bus_cancel_ticket_checked($1,'Stale quote','VCB','0123456789','NGUYEN AN','old-token')",[held.id]),/quote-changed/)
      await as('stranger');await denied("select public.bus_cancel_ticket_checked($1,'Other guest',null,null,null,$2)",[held.id,reviewedQuote.quote_token]);await as('customer')

      // Staff check passengers in; the owner alone touches money and settings.
      await db.exec('reset role')
      await as('otherOwner')
      await rows("select public.bus_set_staff($1,'staff@example.test',true)", [busOp])
      await as('staff')
      assert.equal((await rows('select public.bus_trip_manifest($1) as m', [trip]))[0].m.length, 2)
      await denied('select public.bus_set_payment_options($1,true,false)', [busOp])
      await denied('select public.bus_operator_statement($1)', [busOp])
      await assert.rejects(db.query("select public.bus_mark_ticket($1,'boarded')", [direct.id]), /too-early/)

      // Cancelling inside the free window refunds in full, to an account the traveller gives.
      await as('customer')
      assert.equal((await rows('select public.bus_refund_quote($1) as q', [held.id]))[0].q.refund, 600000)
      await assert.rejects(db.query("select public.bus_cancel_ticket($1,'Đổi lịch','','','')", [held.id]), /refund-account-required/)
      const cancelled = (await rows("select public.bus_cancel_ticket_checked($1,'Đổi lịch','VCB','0123456789','NGUYEN AN',$2) as t", [held.id,reviewedQuote.quote_token]))[0].t
      assert.deepEqual([cancelled.status, cancelled.payment_status, cancelled.refund_amount], ['cancelled', 'refund_pending', 600000])
      assert.equal((await rows("select count(*)::int as n from public.notifications where user_id=$1 and kind='bus.ticket_cancelled' and ref=$2",[users.customer,held.id]))[0].n,1)
      assert.equal((await rows("select public.bus_cancel_ticket_checked($1,'Retry',null,null,null,$2) as t",[held.id,reviewedQuote.quote_token]))[0].t.cancelled_at,cancelled.cancelled_at)
      await as('admin')
      const refunds=(await rows('select public.admin_bus_refunds() as r'))[0].r
      assert.equal(refunds.length, 1)
      const token=refunds[0].refund_token
      await as('customer');await rows("select public.bus_set_refund_account($1,'VCB','9988776655','NGUYEN AN')",[held.id])
      await denied("select public.admin_complete_bus_refund_checked($1,'FT-REF-1',$2)",[held.id,token])
      await as('admin')
      await assert.rejects(rows("select public.admin_complete_bus_refund_checked($1,'FT-REF-1',$2)",[held.id,token]),/refund-changed/)
      const newToken=(await rows('select public.admin_bus_refunds() as r'))[0].r[0].refund_token
      await rows("select public.admin_complete_bus_refund_checked($1,'FT-REF-1',$2)", [held.id,newToken])
      await rows("select public.admin_complete_bus_refund_checked($1,'FT-REF-1',$2)", [held.id,newToken])

      // After the trip: the direct fare was taken at the door, so the operator owes the commission.
      await db.exec('reset role')
      await db.query("update public.bus_trips set departs_at = now() - interval '2 hours' where id=$1", [trip])
      await db.query("update public.bus_tickets set snapshot = jsonb_set(snapshot,'{departs_at}',to_jsonb(now() - interval '2 hours')) where trip_id=$1", [trip])
      await as('staff')
      await rows("select public.bus_mark_ticket($1,'boarded')", [direct.id])
      await as('admin')
      const [cand] = (await rows('select public.admin_bus_settlement_candidates() as c'))[0].c
      assert.deepEqual([cand.count, cand.gross, cand.paid, cand.commission, cand.net], [1, 300000, 0, 24000, -24000])
      const today = (await rows("select (now() at time zone 'Asia/Ho_Chi_Minh')::date::text as d"))[0].d
      await rows('select public.admin_create_bus_settlement($1,$2::date)', [busOp, today])
      await assert.rejects(db.query('select public.admin_create_bus_settlement($1,$2::date)', [busOp, today]), /nothing-to-settle/)
      await as('otherOwner')
      const statement = (await rows('select public.bus_operator_statement($1) as s', [busOp]))[0].s
      assert.deepEqual([statement.unsettled.count, statement.settlements[0].net], [0, -24000])
      await as('customer')
      assert.deepEqual((await rows('select public.account_deletion_blockers() as b'))[0].b.filter((b) => b.startsWith('bus')), ['bus-record'])
      await db.exec('reset role')
      for (const table of ['bus_tickets', 'bus_operators', 'bus_ticket_seats']) {
        await as('customer'); await denied(`select * from public.${table}`)
      }
    })
    await t.test('bus round-trip order: atomic two-leg seats, one receipt, both manifests and one refund', async () => {
      await db.exec('reset role')
      const layout = { decks:1, rows:1, cols:2, seats:[{code:'A1',deck:0,row:0,col:0},{code:'A2',deck:0,row:0,col:1}] }
      const op = (await rows("insert into public.bus_operators(applicant_id,name,phone,address,status) values($1,'Roundtrip Operator','0900000000','QA operator address','approved') returning id", [users.otherOwner]))[0].id
      await rows("insert into public.bus_members(operator_id,user_id,role) values($1,$2,'owner')",[op,users.otherOwner])
      await as('otherOwner')
      const vehicle = (await rows("select public.bus_save_vehicle($1,null,'Roundtrip coach','seat',$2::jsonb) as id",[op,JSON.stringify(layout)]))[0].id
      const makeRoute = async (from,to) => (await rows('select public.bus_save_route($1,null,$2::jsonb) as id',[op,JSON.stringify({from_stop:from,to_stop:to,from_name:from,to_name:to,pickup:'QA pick-up',dropoff:'QA drop-off',duration_minutes:120,free_cancel_hours:24,published:true})]))[0].id
      const aRoute=await makeRoute('hanoi','sapa'), bRoute=await makeRoute('sapa','hanoi')
      await db.exec('reset role')
      const makeTrip = async (route,days) => (await rows("insert into public.bus_trips(route_id,vehicle_id,departs_at,price,layout,seat_count) values($1,$2,now()+make_interval(days=>$3),200000,$4::jsonb,2) returning id",[route,vehicle,days,JSON.stringify(layout)]))[0].id
      const a=await makeTrip(aRoute,4), b=await makeTrip(bRoute,6)
      const reserve = async key => (await rows("select public.bus_reserve_roundtrip($1,$2,array['A1'],array['A1'],'Demo combined','0900000000',$3,200000,200000) as g",[a,b,key]))[0].g
      await as('customer')
      const key=crypto.randomUUID(), held=await reserve(key)
      assert.deepEqual([held.status,held.total_price,held.tickets.length],['held',400000,2])
      assert.equal((await reserve(key)).id,held.id)
      assert.equal((await rows('select public.bus_roundtrip_for_request($1) as g',[key]))[0].g.id,held.id)
      const initialQuote=(await rows('select public.bus_roundtrip_refund_quote($1) as q',[held.id]))[0].q
      await assert.rejects(db.query("select public.bus_cancel_roundtrip($1,'old endpoint',null,null,null)",[held.id]),/permission denied/)

      assert.ok(held.tickets.every(k=>k.roundtrip_id===held.id && k.status==='held'))
      await assert.rejects(db.query("select public.bus_cancel_ticket($1,'cancel',null,null,null)",[held.tickets[0].id]),/roundtrip-required/)
      await assert.rejects(db.query('select public.bus_confirm_simulated_roundtrip($1)',[held.id]),/not-simulated-ticket/)
      await as('stranger')
      assert.equal((await rows('select public.bus_roundtrip_for_request($1) as g',[key]))[0].g,null)
      for (const fn of ['bus_roundtrip_ticket','bus_roundtrip_refund_quote','bus_confirm_simulated_roundtrip']) await denied(`select public.${fn}($1)`,[held.id])
      await denied("select public.bus_cancel_roundtrip_checked($1,'no',null,null,null,(public.bus_roundtrip_refund_quote($1)->>'quote_token'))",[held.id])
      await denied("select public.bus_cancel_ticket($1,'no',null,null,null)",[held.tickets[0].id])
      await db.exec('reset role')
      const transfer = async (id,amount,code=held.payment_code) => (await rows("select public.apply_sepay_transfer($1::jsonb,'QA-ACCOUNT',false) as r",[JSON.stringify({id,transferAmount:amount,transferType:'in',content:code,accountNumber:'QA-ACCOUNT'})]))[0].r
      assert.equal((await transfer(99501,200000,held.tickets[0].payment_code)).outcome,'not-pending','child codes cannot confirm half an order')
      assert.equal((await transfer(99502,100000)).outcome,'underpaid')
      assert.equal((await transfer(99502,100000)).duplicate,true)
      await as('customer')
      const partQuote=(await rows('select public.bus_roundtrip_refund_quote($1) as q',[held.id]))[0].q
      assert.equal(partQuote.cancellable,false);assert.equal(partQuote.reason,'payment-in-progress')
      await db.exec('reset role')
      assert.equal((await transfer(99503,300000)).outcome,'paid')
      await as('customer')
      await assert.rejects(db.query("select public.bus_cancel_roundtrip_checked($1,'stale quote',null,null,null,$2)",[held.id,initialQuote.quote_token]),/quote-changed/)
      const paid=(await rows('select public.bus_roundtrip_ticket($1) as g',[held.id]))[0].g
      assert.ok(paid.tickets.every(k=>k.status==='confirmed' && k.payment_status==='paid'))
      const paidQuote=(await rows('select public.bus_roundtrip_refund_quote($1) as q',[held.id]))[0].q
      await db.exec('reset role')
      await rows("update public.bus_tickets set snapshot=jsonb_set(snapshot,'{route,free_cancel_hours}','100000') where id=$1",[held.tickets[0].id])
      await as('customer')
      assert.equal((await rows('select public.bus_roundtrip_refund_quote($1) as q',[held.id]))[0].q.refund,200000)
      await assert.rejects(db.query("select public.bus_cancel_roundtrip_checked($1,'stale deadline','QA BANK','0123456789','DEMO QA',$2)",[held.id,paidQuote.quote_token]),/quote-changed/)
      await db.exec('reset role')
      await rows("update public.bus_tickets set snapshot=jsonb_set(snapshot,'{route,free_cancel_hours}','24') where id=$1",[held.tickets[0].id])

      await as('otherOwner')
      for (const trip of [a,b]) assert.ok((await rows('select public.bus_trip_manifest($1) as m',[trip]))[0].m.some(k=>k.payment_status==='paid' && k.payment_code===held.payment_code && k.roundtrip_id===held.id))
      await as('customer')
      assert.equal((await rows('select public.bus_roundtrip_refund_quote($1) as q',[held.id]))[0].q.refund,400000)
      await assert.rejects(db.query("select public.bus_cancel_roundtrip_checked($1,'cancel',null,null,null,(public.bus_roundtrip_refund_quote($1)->>'quote_token'))",[held.id]),/refund-account-required/)
      const cancelled=(await rows("select public.bus_cancel_roundtrip_checked($1,'cancel','QA BANK','0123456789','DEMO QA',(public.bus_roundtrip_refund_quote($1)->>'quote_token')) as g",[held.id]))[0].g
      assert.ok(cancelled.tickets.every(k=>k.status==='cancelled' && k.payment_status==='refund_pending'))
      const cancellationNotices=await rows("select body,link from public.notifications where user_id=$1 and kind='bus.order_cancelled' and ref=$2",[users.customer,held.id])
      assert.equal(cancellationNotices.length,1,'one notice after both legs commit')
      assert.match(cancellationNotices[0].body,/400.000đ/)
      assert.equal(cancellationNotices[0].link,'/bus/roundtrip/ticket/'+held.id)
      await db.exec('reset role')
      assert.equal((await rows("select private.notification_email_skip_reason(n) as reason from public.notifications n where user_id=$1 and kind='bus.seats_held' and ref=$2",[users.customer,held.id]))[0].reason,'bus-state-superseded')
      await as('customer')
      await assert.rejects(db.query("select public.bus_set_refund_account($1,'QA','0123456789','DEMO QA')",[held.tickets[0].id]),/roundtrip-required/)
      await as('admin')
      await assert.rejects(db.query("select public.admin_complete_bus_refund($1,'QA-BLOCK')",[held.tickets[0].id]),/roundtrip-required/)
      assert.ok(!(await rows('select public.admin_bus_refunds() as r'))[0].r.some(k=>held.tickets.some(t=>t.id===k.id)))
      assert.equal((await rows('select public.admin_bus_roundtrip_refunds() as r'))[0].r.find(g=>g.id===held.id).refund_amount,400000)
      const operationRefund=(await rows('select public.admin_ecosystem_operations() as s'))[0].s.tasks.filter(r=>r.id==='refund-bus:'+held.id)
      assert.equal(operationRefund.length,1,'one queue item for both refund legs')
      assert.equal(operationRefund[0].amount,400000,'combined refund is not doubled')
      const pendingFinance=(await rows('select public.admin_ecosystem_operations() as s'))[0].s.finance
      const staleRefund=(await rows('select public.admin_bus_roundtrip_refunds() as r'))[0].r.find(g=>g.id===held.id).refund_token
      await db.exec('reset role')
      await rows("update public.bus_tickets set refund_holder='INCONSISTENT HOLDER' where id=$1",[held.tickets[0].id])
      await as('customer')
      assert.equal((await rows('select public.bus_roundtrip_ticket($1) as g',[held.id]))[0].g.refund_account_set,false,'legacy mismatched accounts can be corrected from the customer form')
      await rows("select public.bus_roundtrip_refund_account($1,'NEW QA BANK','1234567890','NEW DEMO QA')",[held.id])
      await as('admin')
      await assert.rejects(db.query("select public.admin_complete_bus_roundtrip_refund_checked($1,'QA-STALE',$2)",[held.id,staleRefund]),/refund-changed/)
      await assert.rejects(db.query("select public.admin_complete_bus_roundtrip_refund($1,'QA-LEGACY')",[held.id]),/permission denied/)
      await rows("select public.admin_complete_bus_roundtrip_refund_checked($1,'QA-ONE-REFUND',(select x->>'refund_token' from jsonb_array_elements(public.admin_bus_roundtrip_refunds()) x where x->>'id'=($1::uuid)::text))",[held.id])
      const completedFinance=(await rows('select public.admin_ecosystem_operations() as s'))[0].s.finance
      assert.equal(completedFinance.refunded-pendingFinance.refunded,400000)
      assert.equal(pendingFinance.refund_pending-completedFinance.refund_pending,400000)
      await as('customer')
      assert.equal((await rows('select public.bus_roundtrip_ticket($1) as g',[held.id]))[0].g.payment_status,'refunded')
      await db.exec('reset role')
      assert.equal((await rows('select count(*)::int as n from public.bus_ticket_seats where ticket_id=any($1::uuid[])',[held.tickets.map(k=>k.id)]))[0].n,0)
      assert.equal((await rows('select count(*)::int as n from public.payment_transactions where bus_roundtrip_id=$1 and outcome=\'paid\'',[held.id]))[0].n,1)
      // A conflict on the second leg rolls back the first leg, its ticket and notifications.
      await as('stranger')
      await rows("select public.bus_reserve($1,array['A1'],'Another Demo','0900000001','direct',$2,200000)",[b,crypto.randomUUID()])
      await as('customer')
      await assert.rejects(reserve(crypto.randomUUID()),/seat-taken/)
      await db.exec('reset role')
      assert.equal((await rows("select count(*)::int as n from public.bus_ticket_seats where trip_id=$1 and seat_code='A1'",[a]))[0].n,0)
      // Late payment must reacquire both legs or neither. No partial confirmation.
      const lateA=await makeTrip(aRoute,8), lateB=await makeTrip(bRoute,10)
      const newGroup=async()=> (await rows("select public.bus_reserve_roundtrip($1,$2,array['A1'],array['A1'],'Late Demo','0900000000',$3,200000,200000) as g",[lateA,lateB,crypto.randomUUID()]))[0].g
      await as('customer')
      const late=await newGroup()
      await db.exec('reset role')
      await rows("update public.bus_tickets set hold_until=now()-interval '1 minute' where roundtrip_id=$1",[late.id])
      await rows('select public.bus_expire_holds()')
      await as('stranger')
      const rival=(await rows("select public.bus_reserve($1,array['A1'],'Rival Demo','0900000001','direct',$2,200000) as k",[lateB,crypto.randomUUID()]))[0].k
      await db.exec('reset role')
      assert.equal((await transfer(99504,400000,late.payment_code)).outcome,'seats-gone')
      assert.equal((await rows('select count(*)::int as n from public.bus_ticket_seats where trip_id=$1',[lateA]))[0].n,0)
      await as('customer')
      assert.ok((await rows('select public.bus_roundtrip_ticket($1) as g',[late.id]))[0].g.tickets.every(k=>k.status==='expired' && k.payment_status==='unpaid'))
      await as('stranger')
      await rows("select public.bus_cancel_ticket($1,'Release QA',null,null,null)",[rival.id])
      await db.exec('reset role')
      assert.equal((await transfer(99505,400000,late.payment_code)).outcome,'paid','late receipt reacquires both free legs atomically')
      await as('customer')
      assert.ok((await rows('select public.bus_roundtrip_ticket($1) as g',[late.id]))[0].g.tickets.every(k=>k.payment_status==='paid'))
      // A trip cancelled by its owner blocks paying the remaining leg too.
      await as('otherOwner')
      await rows("select public.bus_set_trip($1,'cancelled',null)",[lateA])
      await db.exec('reset role')
      assert.equal((await transfer(99506,400000,late.payment_code)).outcome,'not-pending')
      // Simulated groups never enter real payment/refund ledgers.
      const ledgerBefore=(await rows('select count(*)::int as n from public.payment_transactions'))[0].n
      await rows("update public.bus_operators set is_simulated=true,simulation_key='qa-roundtrip' where id=$1",[op])
      const simA=await makeTrip(aRoute,12), simB=await makeTrip(bRoute,14)
      await as('customer')
      const sim=(await rows("select public.bus_reserve_roundtrip($1,$2,array['A1'],array['A1'],'Sim Demo','0900000000',$3,200000,200000) as g",[simA,simB,crypto.randomUUID()]))[0].g
      assert.equal(sim.is_simulated,true)
      const simPaid=(await rows('select public.bus_confirm_simulated_roundtrip($1) as g',[sim.id]))[0].g
      assert.ok(simPaid.tickets.every(k=>k.payment_status==='paid'))
      assert.equal((await rows('select public.bus_confirm_simulated_roundtrip($1) as g',[sim.id]))[0].g.id,sim.id)
      const simRefund=(await rows("select public.bus_cancel_roundtrip_checked($1,'Sim cancel',null,null,null,(public.bus_roundtrip_refund_quote($1)->>'quote_token')) as g",[sim.id]))[0].g
      assert.equal(simRefund.payment_status,'refunded')
      await db.exec('reset role')
      assert.equal((await transfer(99507,400000,sim.payment_code)).outcome,'simulation-ticket')
      assert.equal((await rows('select count(*)::int as n from public.payment_transactions'))[0].n,ledgerBefore)
      await rows('update public.bus_operators set is_simulated=false,simulation_key=null where id=$1',[op])
      await as('customer')
      for (const table of ['bus_roundtrip_orders','bus_tickets']) await denied(`select * from public.${table}`)
    })

    await t.test('native flight Demo: round trips, private passenger data, holds, simulated payment and full refund', async () => {
      await db.exec('reset role')
      const paymentsBefore = (await rows('select count(*)::int as n from public.payment_transactions'))[0].n
      await as(null)
      const date = (await rows("select ((now() at time zone 'Asia/Ho_Chi_Minh')::date+3)::text as d"))[0].d
      const backDate = (await rows("select ((now() at time zone 'Asia/Ho_Chi_Minh')::date+5)::text as d"))[0].d
      const search = async (from, to, day) => (await rows('select public.flight_demo_search($1,$2,$3::date) as f', [from, to, day]))[0].f
      const outbound = (await search('SGN', 'DAD', date))[0]
      const inbound = (await search('DAD', 'SGN', backDate))[0]
      assert.ok(outbound.is_demo && outbound.seats_left === 72)
      await assert.rejects(search('SGN','SGN',date), /invalid-airports/)
      const reserve = async (key, back = inbound.id, total = (outbound.price + inbound.price)*2) => (await rows('select public.flight_demo_reserve($1,$2,$3::text[],$4,$5,$6) as k', [outbound.id,back,['Demo An','Demo Binh'],'0900000000',key,total]))[0].k
      await assert.rejects(reserve(crypto.randomUUID()), /permission denied|login-required/)
      await as('customer')
      await assert.rejects(reserve(crypto.randomUUID(), inbound.id, 1), /price-changed/)
      const key = crypto.randomUUID(), held = await reserve(key)
      assert.equal((await reserve(key)).id, held.id)
      assert.deepEqual([held.status,held.payment_status,held.legs.length,held.legs[0].seats], ['held','unpaid',2,['1A','1B']])
      assert.equal((await search('SGN','DAD',date))[0].seats_left,70)
      assert.equal((await search('DAD','SGN',backDate))[0].seats_left,70)
      assert.ok(!JSON.stringify(await search('SGN','DAD',date)).includes('Demo An'))
      await as('stranger')
      for (const fn of ['flight_demo_ticket','flight_demo_confirm','flight_demo_cancel']) await denied(`select public.${fn}($1)`,[held.id])
      assert.deepEqual((await rows('select public.flight_demo_my_tickets() as k'))[0].k,[])
      await as('customer')
      const paid = (await rows('select public.flight_demo_confirm($1) as k',[held.id]))[0].k
      assert.deepEqual([paid.status,paid.payment_status],['confirmed','paid'])
      assert.equal((await rows('select public.flight_demo_confirm($1) as k',[held.id]))[0].k.id,held.id)
      const refund = (await rows('select public.flight_demo_cancel($1) as k',[held.id]))[0].k
      assert.deepEqual([refund.status,refund.payment_status,refund.refund_amount],['cancelled','refunded',held.total_price])
      assert.equal((await rows('select public.flight_demo_cancel($1) as k',[held.id]))[0].k.refund_amount,held.total_price)
      assert.equal((await search('SGN','DAD',date))[0].seats_left,72)
      assert.equal((await search('DAD','SGN',backDate))[0].seats_left,72)
      assert.equal((await reserve(key)).status,'cancelled','retrying a cancelled request must not hold seats again')
      const expiring = await reserve(crypto.randomUUID(),null,outbound.price*2)
      await db.exec('reset role')
      await db.query("update public.flight_demo_bookings set hold_until=now()-interval '1 minute' where id=$1",[expiring.id])
      await as('customer')
      assert.equal((await rows('select public.flight_demo_confirm($1) as k',[expiring.id]))[0].k.status,'expired')
      assert.equal((await search('SGN','DAD',date))[0].seats_left,72)
      for (const table of ['flight_demo_bookings','flight_demo_departures','flight_demo_seats']) await denied(`select * from public.${table}`)
      // Capacity is checked atomically by the server, never trusted from a card.
      for (let i=0;i<8;i++) await rows('select public.flight_demo_reserve($1,null,$2::text[],$3,$4,$5)', [outbound.id,Array(9).fill('Demo traveller'),'0900000000',crypto.randomUUID(),outbound.price*9])
      assert.equal((await search('SGN','DAD',date))[0].seats_left,0)
      await assert.rejects(reserve(crypto.randomUUID(),null,outbound.price*2),/seat-taken/)
      await db.exec('reset role')
      assert.equal((await rows('select count(*)::int as n from public.payment_transactions'))[0].n,paymentsBefore,'Demo flight payments never enter the bank ledger')
    })

    await t.test('admin payment attention counts bus exceptions and excludes simulated transfers', async () => {
      await as('admin')
      const before = (await rows('select public.admin_overview() as d'))[0].d.payments_attention
      await db.exec('reset role')
      await db.exec("insert into public.payment_transactions(id,provider,amount,outcome,raw) values (99101,'sepay',10000,'seats-gone','{}'),(99102,'sepay',10000,'pay-operator','{}'),(-99103,'sepay-mock',10000,'underpaid','{}')")
      await as('admin')
      assert.equal((await rows('select public.admin_overview() as d'))[0].d.payments_attention, before + 2)
      await db.exec('reset role')
      await db.exec('delete from public.payment_transactions where id in (99101,99102,-99103)')
    })

    await t.test('FoodTrip simulated fleet: persistent seats and tickets, isolated payments and repeatable inventory', async () => {
      await db.exec('reset role')
      const fleet = await rows('select id from public.bus_operators where is_simulated order by simulation_key')
      assert.equal(fleet.length, 3)
      assert.equal((await rows('select count(*)::int as n from public.bus_routes r join public.bus_operators o on o.id=r.operator_id where o.is_simulated'))[0].n, 16)
      const layouts = await rows('select v.layout,v.seat_count from public.bus_vehicles v join public.bus_operators o on o.id=v.operator_id where o.is_simulated')
      assert.equal(layouts.length, 16)
      for (const v of layouts) assert.equal((await rows('select private.bus_layout_seats($1::jsonb) as n', [JSON.stringify(v.layout)]))[0].n, v.seat_count)
      const day = (await rows("select ((now() at time zone 'Asia/Ho_Chi_Minh')::date+3)::text as d"))[0].d
      await as('customer')
      await denied('select public.admin_refresh_simulated_buses()')
      assert.deepEqual((await rows('select public.bus_my_operators() as o'))[0].o, [])
      const found = (await rows("select public.bus_search('hanoi','sapa',$1::date) as t", [day]))[0].t.filter((t) => t.operator.is_simulated)
      assert.equal(found.length, 2)
      const trip = found[0]
      await denied('select public.bus_operator_overview($1)', [trip.operator.id])
      const detail = (await rows('select public.bus_trip_detail($1) as t', [trip.id]))[0].t
      const seats = detail.layout.seats.slice(0,2).map((s) => s.code)
      const key = '33333333-3333-4333-8333-333333333333'
      const held = (await rows("select public.bus_reserve($1,$2::text[],'Simulated guest','0900000000','online',$3,$4::bigint) as t", [trip.id,seats,key,trip.price*2]))[0].t
      assert.equal(held.is_simulated, true)
      assert.equal(held.trip.operator.is_simulated, true)
      await as('stranger')
      await denied('select public.bus_confirm_simulated_payment($1)', [held.id])
      await as('customer')
      const paid = (await rows('select public.bus_confirm_simulated_payment($1) as t', [held.id]))[0].t
      assert.deepEqual([paid.status,paid.payment_status], ['confirmed','paid'])
      assert.equal((await rows('select public.bus_confirm_simulated_payment($1) as t', [held.id]))[0].t.id, paid.id)
      assert.ok((await rows('select public.bus_my_tickets() as t'))[0].t.some((t) => t.id===paid.id))
      await as('admin')
      const before = (await rows('select public.admin_refresh_simulated_buses() as r'))[0].r
      assert.equal(before.created, 0, 'refresh never doubles departures or clears reservations')
      assert.equal((await rows('select public.bus_trip_detail($1) as t', [trip.id]))[0].t.taken.length, 2)
      assert.ok((await rows('select public.bus_my_operators() as o'))[0].o.some((o) => o.id===trip.operator.id && o.role==='owner'))
      assert.ok((await rows('select public.admin_list_bus_operators(null) as o'))[0].o.some((o) => o.id===trip.operator.id && o.is_simulated))
      await rows("select public.admin_set_bus_operator($1,'suspended','Pause simulation',null)", [trip.operator.id])
      await rows('select public.admin_refresh_simulated_buses()')
      assert.equal((await rows("select public.bus_search('hanoi','sapa',$1::date) as t", [day]))[0].t.filter((t) => t.operator.id===trip.operator.id).length, 0)
      await rows("select public.admin_set_bus_operator($1,'approved','',null)", [trip.operator.id])
      await db.exec('reset role')
      await db.exec('set role service_role')
      const ignored = (await rows("select public.apply_sepay_transfer($1::jsonb,'QA',false) as r", [JSON.stringify({ id: 9399,transferType:'in',transferAmount:paid.total_price,content:paid.payment_code,accountNumber:'QA' })]))[0].r
      assert.equal(ignored.outcome, 'simulation-ticket')
      await db.exec('reset role')
      assert.equal((await rows('select count(*)::int as n from public.payment_transactions where bus_ticket_id=$1', [paid.id]))[0].n, 0)
      const real = (await rows('select id from public.bus_tickets where not is_simulated and roundtrip_id is null and user_id=$1 limit 1', [users.customer]))[0]
      await db.query("update public.bus_trips set departs_at=now()-interval '1 hour' where id=$1", [trip.id])
      assert.equal((await rows('select count(*)::int as n from private.bus_settleable($1,current_date)', [trip.operator.id]))[0].n, 0, 'even a paid, unrefunded simulation is never settled')
      await as('customer')
      await assert.rejects(db.query('select public.bus_confirm_simulated_payment($1)', [real.id]), /not-simulated-ticket/)
      const cancelled = (await rows("select public.bus_cancel_ticket($1,'Cancel simulation',null,null,null) as t", [paid.id]))[0].t
      assert.deepEqual([cancelled.status,cancelled.payment_status,cancelled.refund_amount], ['cancelled','refunded',paid.total_price])
      assert.equal((await rows('select public.bus_trip_detail($1) as t', [trip.id]))[0].t.taken.length, 0)
      await db.exec('reset role')
      await db.query("update public.bus_trips set departs_at=now()-interval '1 hour' where id=$1", [trip.id])
      assert.equal((await rows('select count(*)::int as n from private.bus_settleable($1,current_date)', [trip.operator.id]))[0].n, 0)
    })
    await t.test('bus partnership: submit, revise, review, tenant roles and private contact separation', async () => {
      const application = { name:'QA Bus Partnership', legal_name:'QA Transport Company', tax_code:'PRIVATE-QA-TAX', license:'QA-LICENCE', address:'QA office address', description:'QA public company profile', contact_name:'Private contact person', contact_email:'private-contact@example.test', phone:'0900000000', fleet_size:5, service_area:'Hanoi and Sapa', accepted:true, is_simulated:true }
      await as('owner')
      await assert.rejects(db.query('select public.bus_submit_application(null,$1::jsonb)', [JSON.stringify({ ...application, accepted:false })]), /application-consent-required/)
      const op = (await rows('select public.bus_submit_application(null,$1::jsonb) as id', [JSON.stringify(application)]))[0].id
      assert.equal((await rows('select public.bus_submit_application(null,$1::jsonb) as id', [JSON.stringify(application)]))[0].id, op, 'repeated submission updates the one pending application')
      let details = (await rows('select public.bus_partner_application($1) as a', [op]))[0].a
      assert.equal(details.profile.contact_email, application.contact_email)
      assert.deepEqual(details.history.map((e) => e.action), ['submitted','updated'])
      await denied("select public.bus_save_vehicle($1,null,'Coach','seat',$2::jsonb)", [op, JSON.stringify({ decks:1,rows:1,cols:1,seats:[{code:'01',deck:0,row:0,col:0}] })])
      await as('stranger')
      await denied('select public.bus_partner_application($1)', [op])
      await denied('select public.bus_submit_application($1,$2::jsonb)', [op, JSON.stringify(application)])
      await denied("select public.admin_set_bus_operator($1,'approved','',10)", [op])
      await as(null)
      assert.ok(!(await rows('select public.bus_operator_directory() as o'))[0].o.some((o) => o.id===op))
      await assert.rejects(db.query('select public.bus_operator_profile($1)', [op]), /operator-unavailable/)
      await as('admin')
      await rows("select public.admin_set_bus_operator($1,'rejected','Please clarify the service area',null)", [op])
      await as('owner')
      await rows('select public.bus_submit_application($1,$2::jsonb)', [op, JSON.stringify({ ...application, service_area:'Hanoi, Sapa and Ninh Binh' })])
      details = (await rows('select public.bus_partner_application($1) as a', [op]))[0].a
      assert.ok(details.history.some((e) => e.action==='rejected' && e.note.includes('clarify')))
      assert.ok(details.history.some((e) => e.action==='resubmitted'))
      await as('admin')
      await rows("select public.admin_set_bus_operator($1,'approved','Partnership approved',12)", [op])
      await as('owner')
      assert.ok((await rows('select public.bus_my_operators() as o'))[0].o.some((o) => o.id===op && o.role==='owner' && !o.is_simulated))
      await assert.rejects(db.query('select public.bus_submit_application($1,$2::jsonb)', [op, JSON.stringify(application)]), /application-not-editable/)
      const layout={decks:1,rows:1,cols:1,seats:[{code:'01',deck:0,row:0,col:0}]}
      await rows("select public.bus_save_vehicle($1,null,'Partnership coach','seat',$2::jsonb)", [op,JSON.stringify(layout)])
      await rows('select public.bus_save_route($1,null,$2::jsonb)', [op,JSON.stringify({from_stop:'hanoi',to_stop:'sapa',from_name:'Hà Nội',to_name:'Sa Pa',pickup:'QA pickup',dropoff:'QA dropoff',duration_minutes:360,free_cancel_hours:24,published:true})])
      await rows("select public.bus_set_staff($1,'staff@example.test',true)", [op])
      await as('staff')
      assert.equal((await rows('select public.bus_operator_overview($1) as d', [op]))[0].d.vehicles.length, 1)
      await denied('select public.bus_partner_application($1)', [op])
      await denied("select public.bus_save_vehicle($1,null,'Forbidden','seat',$2::jsonb)", [op,JSON.stringify(layout)])
      await as(null)
      const publicProfile=(await rows('select public.bus_operator_profile($1) as o', [op]))[0].o
      assert.equal(publicProfile.routes.length, 1)
      assert.equal(publicProfile.vehicles.length, 1)
      assert.equal(publicProfile.phone, application.phone)
      for (const secret of [application.tax_code,application.contact_email,application.contact_name,application.license]) assert.ok(!JSON.stringify(publicProfile).includes(secret))
      assert.ok((await rows('select public.bus_operator_directory() as o'))[0].o.some((o) => o.id===op))
      await as('admin')
      await rows("select public.admin_set_bus_operator($1,'suspended','QA partnership paused',null)", [op])
      await as(null)
      await assert.rejects(db.query('select public.bus_operator_profile($1)', [op]), /operator-unavailable/)
      assert.ok(!(await rows('select public.bus_operator_directory() as o'))[0].o.some((o) => o.id===op))
    })
    await t.test('tour atomic checkout saves method, recovers only own requests and rolls back unavailable payment choices',async()=>{
      await db.exec('reset role')
      await db.exec('alter table public.tours disable trigger tours_publish_guard')
      const [{id:tour}]=await rows("insert into public.tours(operator_id,title,destination,description,meeting_point,published) values($1,'Atomic Booking Tour','Đà Nẵng','Atomic request with consistent payment method.','QA meeting point',true) returning id",[operator])
      await db.exec('alter table public.tours enable trigger tours_publish_guard')
      const [{id:dep}]=await rows("insert into public.tour_departures(tour_id,starts_at,ends_at,capacity,price) values($1,now()+interval '6 days',now()+interval '6 days 4 hours',10,200000) returning id",[tour])
      const reserve=async(key,method='direct')=>(await rows("select public.tour_reserve_party_with_payment($1,2,0,0,null,0,'Demo atomic tour','0900000000',$2,400000,$3) as id",[dep,key,method]))[0].id
      await as('tourOwner')
      await rows('select public.tour_set_payment_options($1,true,false)',[operator])
      await as('customer')
      await assert.rejects(reserve(crypto.randomUUID()),/payment-method-unavailable/)
      await db.exec('reset role')
      assert.equal((await rows('select count(*)::int as n from public.tour_reservations where departure_id=$1',[dep]))[0].n,0,'failed method selection rolls back reservation')
      await as('tourOwner');await rows('select public.tour_set_payment_options($1,true,true)',[operator])
      await as('customer')
      const key=crypto.randomUUID(),id=await reserve(key)
      assert.equal(await reserve(key),id)
      assert.equal((await rows('select public.tour_request_for_key($1) as id',[key]))[0].id,id)
      await assert.rejects(reserve(key,'online'),/request-key-conflict/)
      await as('stranger')
      assert.equal((await rows('select public.tour_request_for_key($1) as id',[key]))[0].id,null)
      await as('tourOwner')
      assert.equal((await rows('select payment_method from public.tour_reservations where id=$1',[id]))[0].payment_method,'direct')
      await rows("select public.tour_set_reservation($1,'confirmed','QA confirmed')",[id])
      await as('customer');await rows("select public.tour_set_reservation($1,'cancelled','QA cancelled')",[id])
      assert.equal((await rows('select public.tour_detail($1) as t',[tour]))[0].t.departures.find(d=>d.id===dep).available,10)
      assert.equal(await reserve(key),id,'retry does not revive a cancelled booking')
      const paidId=await reserve(crypto.randomUUID(),'online')
      await as('tourOwner');await rows("select public.tour_set_reservation($1,'confirmed','QA confirmed')",[paidId])
      await db.exec('reset role')
      const code=(await rows('select payment_code from public.tour_reservations where id=$1',[paidId]))[0].payment_code
      await rows("select public.apply_sepay_transfer($1::jsonb,'QA-TOUR',false)",[JSON.stringify({id:99600,transferAmount:100000,transferType:'in',content:code,accountNumber:'QA-TOUR'})])
      await as('customer')
      await assert.rejects(db.query("select public.tour_choose_payment($1,'direct')",[paidId]),/payment-in-progress/)
      await db.exec('reset role')
      await rows("select public.apply_sepay_transfer($1::jsonb,'QA-TOUR',false)",[JSON.stringify({id:99601,transferAmount:300000,transferType:'in',content:code,accountNumber:'QA-TOUR'})])
      await as('tourOwner');await rows("select public.tour_set_reservation($1,'cancelled','QA operator cancels')",[paidId])
      await as('admin')
      const pending=(await rows('select public.admin_tour_refunds() as r'))[0].r.find(r=>r.id===paidId)
      await assert.rejects(db.query("select public.admin_complete_tour_refund_checked($1,'QA-MISSING-ACCOUNT',$2)",[paidId,pending.refund_token]),/refund-account-required/)
      await as('customer');await rows("select public.tour_set_refund_account($1,'QA BANK','0123456789','DEMO QA')",[paidId])
      await denied('select public.admin_tour_refunds()')
      await as('admin')
      await assert.rejects(db.query("select public.admin_complete_tour_refund_checked($1,'QA-STALE',$2)",[paidId,pending.refund_token]),/refund-changed/)
      await assert.rejects(db.query("select public.admin_complete_tour_refund($1,'QA-LEGACY')",[paidId]),/permission denied/)
      const current=(await rows('select public.admin_tour_refunds() as r'))[0].r.find(r=>r.id===paidId)
      await rows("select public.admin_complete_tour_refund_checked($1,'QA-TOUR-REFUND',$2)",[paidId,current.refund_token])
      await rows("select public.admin_complete_tour_refund_checked($1,'QA-DUPLICATE',$2)",[paidId,current.refund_token])
      await as('customer')
      assert.equal((await rows('select public.tour_my_reservations() as r'))[0].r.find(r=>r.id===paidId).payment_status,'refunded')
      await db.exec('reset role')
      assert.equal((await rows('select refund_reference from public.tour_reservations where id=$1',[paidId]))[0].refund_reference,'QA-TOUR-REFUND')
      await as('customer')
      const partialId=await reserve(crypto.randomUUID(),null)
      const metadata=(await rows('select public.tour_detail($1) as t',[tour]))[0].t
      assert.ok(metadata.payment.online && metadata.departures[0].payment.direct)
      await as('tourOwner');await rows("select public.tour_set_reservation($1,'confirmed','QA partial confirmed')",[partialId])
      await db.exec('reset role')
      const partialCode=(await rows('select payment_code from public.tour_reservations where id=$1',[partialId]))[0].payment_code
      await rows("select public.apply_sepay_transfer($1::jsonb,'QA-TOUR',false)",[JSON.stringify({id:99602,transferAmount:100000,transferType:'in',content:partialCode,accountNumber:'QA-TOUR'})])
      await as('customer');await rows("select public.tour_set_reservation($1,'cancelled','QA partial cancellation')",[partialId])
      const partialRefund=(await rows('select public.tour_my_reservations() as r'))[0].r.find(r=>r.id===partialId)
      assert.equal(partialRefund.refund_status,'pending')
      assert.equal(partialRefund.refund_amount,100000,'refund only money actually received')
      await rows("select public.tour_set_refund_account($1,'QA BANK','0123456789','DEMO QA')",[partialId])
      await as('admin')
      const partialPending=(await rows('select public.admin_tour_refunds() as r'))[0].r.find(r=>r.id===partialId)
      await rows("select public.admin_complete_tour_refund_checked($1,'QA-PARTIAL-REFUND',$2)",[partialId,partialPending.refund_token])
      await db.exec('reset role')
      assert.equal((await rows('select outcome from public.payment_transactions where id=99602'))[0].outcome,'refunded-partial')
      const notice=async(ref,user,kind)=>rows('select title,body,link from public.notifications where ref=$1 and user_id=$2 and kind=$3',[ref,user,kind])
      for(const kind of ['requested','confirmed','paid','cancelled','refund_pending','refund_account','refunded']){
        const messages=await notice(paidId,users.customer,'tour.'+kind)
        assert.equal(messages.length,1,'one customer notification per '+kind)
        assert.ok(messages[0].link.includes('tourReservation='+paidId))
        assert.ok(messages[0].body.includes(code),'notification identifies the booking')
        assert.ok(!messages[0].body.includes('0123456789'),'bank account stays out of notification/email text')
      }
      for(const kind of ['requested','paid','cancelled_by_guest','refund_pending','refunded']){
        const messages=await notice(paidId,users.tourOwner,'tour.'+kind)
        assert.equal(messages.length,1,'one operator notification per '+kind)
        assert.ok(messages[0].link.includes('reservation='+paidId))
        assert.ok(messages[0].link.includes('operator='+operator))
      }
      assert.equal((await notice(partialId,users.customer,'tour.paid')).length,0,'a partial receipt must not claim full payment')
      const partialNotice=await notice(partialId,users.customer,'tour.refund_pending')
      assert.equal(partialNotice.length,1)
      assert.ok(partialNotice[0].body.includes('100.000'))
      assert.ok(partialNotice[0].body.includes('nhập tài khoản'))



    })
    await t.test('rolling tour schedules renew safely, preserve closed/booked slots and enforce operator permissions',async()=>{
      await db.exec('reset role')
      await db.exec('alter table public.tours disable trigger tours_publish_guard')
      const [{id:tour}]=await rows("insert into public.tours(operator_id,title,destination,description,meeting_point,published) values($1,'Recurring QA Tour','Đà Nẵng','A complete programme for recurring schedule verification.','QA meeting point',true) returning id",[operator])
      await db.exec('alter table public.tours enable trigger tours_publish_guard')
      const save=async(enabled=true,window=60,price=200000)=> (await rows("select public.tour_save_schedule($1,$2,'08:15',array[1,2,3,4,5,6,7],90,12,$3,$4,24) as r",[tour,enabled,price,window]))[0].r
      await as('stranger')
      await denied('select public.tour_schedule_config($1)',[tour])
      await assert.rejects(save(),/not-your-operator/)
      await denied('select public.tour_refresh_schedule($1)',[tour])
      await as('tourManager')
      const result=await save()
      assert.ok(result.created>=58 && result.created<=60)
      assert.equal((await rows('select public.tour_refresh_schedule($1) as r',[tour]))[0].r.created,0)
      await db.exec('reset role')
      const original=await rows('select * from public.tour_departures where tour_id=$1 order by starts_at',[tour])
      assert.ok(original.every(d=>d.price===200000 && d.capacity===12 && d.guide_id===null && Date.parse(d.ends_at)-Date.parse(d.starts_at)===90*60000))
      await as('tourManager')
      await rows('select public.tour_update_departure($1,false,null)',[original[0].id])
      assert.equal((await rows('select public.tour_refresh_schedule($1) as r',[tour]))[0].r.created,0)
      const extended=await save(true,90,250000)
      assert.equal(extended.created,30)
      await db.exec('reset role')
      const preserved=await rows('select * from public.tour_departures where id=any($1::uuid[]) order by starts_at',[original.map(d=>d.id)])
      assert.equal(preserved[0].status,'closed')
      assert.ok(preserved.every(d=>d.price===200000 && d.capacity===12))
      await as('customer')
      const booked=(await rows("select public.tour_reserve($1,1,'Demo schedule QA','0900000000',$2,200000) as id",[original[1].id,crypto.randomUUID()]))[0].id
      assert.ok(booked)
      await as('tourManager')
      await save(false,90,300000)
      assert.equal((await rows('select public.tour_refresh_schedule($1) as r',[tour]))[0].r.created,0)
      await db.exec('reset role')
      await rows('delete from public.tour_departures where id=$1',[original[2].id])
      await as('tourManager')
      assert.equal((await rows('select public.tour_refresh_schedule($1) as r',[tour]))[0].r.created,0,'paused rules do not fill missing slots')
      assert.equal((await save(true,90,300000)).created,1)
      await as(null)
      const date=(await rows("select ((now() at time zone 'Asia/Ho_Chi_Minh')::date+75)::text as d"))[0].d
      assert.ok((await rows('select public.tour_catalog_for_dates($1::date,$1::date) as c',[date]))[0].c.some(d=>d.tour_id===tour && d.price===250000))
      await assert.rejects(db.query("select public.tour_catalog_for_dates(current_date,current_date+93)"),/invalid-dates/)
      await denied('select * from private.tour_schedule_rules')
      await db.exec('reset role')
      await rows('update public.tours set published=false where id=$1',[tour])
      assert.equal((await rows('select private.refresh_tour_schedule($1) as n',[tour]))[0].n,0)
      assert.ok((await rows("select count(*)::int as n from cron.job where jobname='ft-refresh-tour-schedules' and active"))[0].n===1)
    })
    await t.test('published tour programmes remain public after all departures expire, hidden tours stay private',async()=>{
      await db.exec('reset role')
      const [{id:tour}]=await rows('select id from public.tours where operator_id=$1 and published limit 1',[operator])
      await rows("update public.tour_departures set status='closed' where tour_id=$1",[tour])
      await as(null)
      const directory=(await rows('select public.tour_directory() as d'))[0].d
      assert.equal(directory.find(t=>t.tour_id===tour).has_departures,false)
      assert.ok(!(await rows('select public.tour_catalog() as d'))[0].d.some(t=>t.tour_id===tour),'no fake bookable departure')
      assert.ok((await rows("select public.community_tour_feed(null,null,30,'') as f"))[0].f.some(t=>t.id===tour && t.next_departure===null && t.from_price===null))
      assert.ok((await rows('select public.tour_detail($1) as d',[tour]))[0].d)
      assert.ok(!JSON.stringify(directory).includes('applicant_id'))
      await db.exec('reset role')
      await rows('update public.tours set published=false where id=$1',[tour])
      await as(null)
      assert.ok(!(await rows('select public.tour_directory() as d'))[0].d.some(t=>t.tour_id===tour))
      assert.ok(!(await rows("select public.community_tour_feed(null,null,30,'') as f"))[0].f.some(t=>t.id===tour))
    })
    await t.test('flight Demo notifications follow held, paid, refund, cancellation and expiry exactly once',async()=>{
      await as('customer')
      const day=(await rows("select ((now() at time zone 'Asia/Ho_Chi_Minh')::date+290)::text as d"))[0].d
      const f=(await rows("select public.flight_demo_search('SGN','CAH',$1) as f",[day]))[0].f[0]
      const reserve=async(key,seats=[72,71],names=['Demo notice An','Demo notice Binh'])=>(await rows("select public.flight_demo_reserve_seats($1,null,$2,'0900000000',$3,$4,$5,null) as k",[f.id,names,key,f.price*names.length,seats]))[0].k
      const events=async(id)=>(await rows('select public.flight_demo_notifications($1) as n',[id]))[0].n
      const key=crypto.randomUUID(),k=await reserve(key)
      assert.equal((await reserve(key)).id,k.id)
      assert.deepEqual((await events(k.id)).map(n=>n.kind),['flight_demo.held'])
      assert.ok((await events(k.id))[0].body.includes('FTD-'+k.id.slice(0,8).toUpperCase()))
      assert.ok((await events(k.id))[0].body.includes('SGN → CAH'))
      assert.ok(!JSON.stringify(await events(k.id)).includes('0900000000'))
      assert.ok(!JSON.stringify(await events(k.id)).includes('Demo notice An'))
      await as('stranger');await denied('select public.flight_demo_notifications($1)',[k.id])
      await assert.rejects(reserve(crypto.randomUUID(),[72],['Demo false notice']),/seat-taken/)
      assert.equal((await rows("select id from public.notifications where ref=$1",[k.id])).length,0,'stranger sees no private notices')
      await as('customer')
      const paid=(await rows('select public.flight_demo_confirm($1) as k',[k.id]))[0].k
      await rows('select public.flight_demo_confirm($1)',[k.id])
      assert.deepEqual((await events(k.id)).map(n=>n.kind),['flight_demo.held','flight_demo.paid'])
      await rows('select public.flight_demo_cancel_checked($1,$2)',[k.id,paid.state_token])
      await rows('select public.flight_demo_cancel_checked($1,$2)',[k.id,paid.state_token])
      const final=await events(k.id)
      assert.deepEqual(final.map(n=>n.kind),['flight_demo.held','flight_demo.paid','flight_demo.refunded'])
      assert.ok(final[2].body.includes('Demo'))
      await db.exec('reset role')
      const metadata=await rows("select link,email_status,email_error from public.notifications where ref=$1 and kind like 'flight_demo.%'",[k.id])
      assert.equal(metadata.length,3)
      assert.ok(metadata.every(n=>n.link==='/flights/ticket/'+k.id&&n.email_status==='skipped'&&n.email_error==='demo-in-app-only'))
      await as('customer')
      const unpaid=await reserve(crypto.randomUUID(),[1],['Demo unpaid notice'])
      await rows('select public.flight_demo_cancel_checked($1,$2)',[unpaid.id,unpaid.state_token])
      assert.deepEqual((await events(unpaid.id)).map(n=>n.kind),['flight_demo.held','flight_demo.cancelled'])
      const expiring=await reserve(crypto.randomUUID(),[1],['Demo expired notice'])
      await db.exec('reset role');await rows("update public.flight_demo_bookings set hold_until=clock_timestamp()-interval '1 second' where id=$1",[expiring.id])
      await db.exec('select private.flight_demo_expire(); select private.flight_demo_expire()')
      assert.ok((await rows("select exists(select 1 from cron.job where jobname='ft-expire-flight-demo-holds' and active) as ok"))[0].ok)
      await as('customer');await rows('select public.flight_demo_seatmap($1)',[f.id])
      assert.deepEqual((await events(expiring.id)).map(n=>n.kind),['flight_demo.held','flight_demo.expired'])
      await as(null);await denied('select public.flight_demo_notifications($1)',[k.id])
    })
    await t.test('flight confirmation, checked cancellation and expiry use canonical state and live server time',async()=>{
      await as('customer')
      const day=(await rows("select ((now() at time zone 'Asia/Ho_Chi_Minh')::date+298)::text as d"))[0].d
      const f=(await rows("select public.flight_demo_search('BMV','VKG',$1) as f",[day]))[0].f[0]
      const reserve=async()=>(await rows("select public.flight_demo_reserve_seats($1,null,array['Demo sync traveller'],'0900000000',$2,$3,array[72],null) as k",[f.id,crypto.randomUUID(),f.price]))[0].k
      const held=await reserve()
      assert.ok(held.state_token&&held.server_now)
      const paid=(await rows('select public.flight_demo_confirm($1) as k',[held.id]))[0].k
      assert.equal((await rows('select public.flight_demo_confirm($1) as k',[held.id]))[0].k.paid_at,paid.paid_at,'confirm retry does not pay again')
      await assert.rejects(db.query('select public.flight_demo_cancel_checked($1,$2)',[held.id,held.state_token]),/flight-booking-changed/)
      assert.equal((await rows('select public.flight_demo_ticket($1) as k',[held.id]))[0].k.status,'confirmed')
      const cancelled=(await rows('select public.flight_demo_cancel_checked($1,$2) as k',[held.id,paid.state_token]))[0].k
      assert.equal(cancelled.payment_status,'refunded');assert.equal(cancelled.refund_amount,held.total_price)
      assert.equal((await rows('select public.flight_demo_cancel_checked($1,$2) as k',[held.id,paid.state_token]))[0].k.cancelled_at,cancelled.cancelled_at,'cancel retry keeps original refund')
      assert.equal((await rows('select public.flight_demo_confirm($1) as k',[held.id]))[0].k.status,'cancelled','a delayed confirm returns cancellation instead of reviving payment')
      await as('stranger');await denied('select public.flight_demo_cancel_checked($1,$2)',[held.id,paid.state_token])
      await as('customer')
      await db.exec('begin')
      try{
        const expiring=await reserve()
        await db.exec('reset role')
        await rows("update public.flight_demo_bookings set hold_until=clock_timestamp()+interval '20 milliseconds' where id=$1",[expiring.id])
        await db.exec('set role authenticated')
        await new Promise(resolve=>setTimeout(resolve,50))
        const expired=(await rows('select public.flight_demo_confirm($1) as k',[expiring.id]))[0].k
        assert.equal(expired.status,'expired','clock expiry is enforced inside an older transaction')
        assert.equal(expired.payment_status,'unpaid')
        assert.deepEqual((await rows('select public.flight_demo_seatmap($1) as m',[f.id]))[0].m.taken,[])
      }finally{await db.exec('rollback')}
    })
    await t.test('selected Demo flight seats stay atomic, ordered per passenger and private on retries',async()=>{
      await as(null)
      const day=(await rows("select ((now() at time zone 'Asia/Ho_Chi_Minh')::date+300)::text as d"))[0].d
      const backDay=(await rows("select ((now() at time zone 'Asia/Ho_Chi_Minh')::date+302)::text as d"))[0].d
      const out=(await rows("select public.flight_demo_search('SGN','HPH',$1) as f",[day]))[0].f[0]
      const back=(await rows("select public.flight_demo_search('HPH','SGN',$1) as f",[backDay]))[0].f[0]
      const map=async(id)=>(await rows('select public.flight_demo_seatmap($1) as m',[id]))[0].m
      assert.deepEqual((await map(out.id)).taken,[])
      const reserve=async(key,outSeats=[6,1],backSeats=[13,14],total=(out.price+back.price)*2)=>(await rows("select public.flight_demo_reserve_seats($1,$2,array['Demo seat An','Demo seat Binh'],'0900000000',$3,$4,$5,$6) as k",[out.id,back.id,key,total,outSeats,backSeats]))[0].k
      await assert.rejects(reserve(crypto.randomUUID()),/permission denied|login-required/)
      await as('customer')
      for(const seats of [[1],[1,1],[0,2],[1,73],[1,null]])await assert.rejects(reserve(crypto.randomUUID(),seats),/invalid-seats/)
      await assert.rejects(reserve(crypto.randomUUID(),[6,1],[13,14],1),/price-changed/)
      const key=crypto.randomUUID(),held=await reserve(key)
      assert.deepEqual(held.legs.map(l=>l.seats),[['1F','1A'],['3A','3B']],'seat order matches passenger order')
      assert.equal((await reserve(key)).id,held.id)
      await assert.rejects(reserve(key,[1,6]),/request-key-conflict/)
      assert.equal((await rows('select public.flight_demo_for_request($1) as k',[key]))[0].k.id,held.id)
      await as('stranger')
      assert.equal((await rows('select public.flight_demo_for_request($1) as k',[key]))[0].k,null)
      const failedKey=crypto.randomUUID()
      await assert.rejects(reserve(failedKey,[7,8],[13,15]),/seat-taken/)
      await db.exec('reset role')
      assert.equal((await rows('select count(*)::int as n from public.flight_demo_bookings where request_key=$1',[failedKey]))[0].n,0)
      assert.equal((await rows('select count(*)::int as n from public.flight_demo_seats where flight_id=$1 and seat=any(array[7,8])',[out.id]))[0].n,0,'return collision does not hold outbound seats')
      await as(null)
      assert.deepEqual((await map(out.id)).taken,[1,6])
      assert.ok(!JSON.stringify(await map(out.id)).includes('Demo seat An'))
      await as('customer')
      await rows('select public.flight_demo_confirm($1)',[held.id])
      const refunded=(await rows('select public.flight_demo_cancel($1) as k',[held.id]))[0].k
      assert.equal(refunded.refund_amount,held.total_price)
      assert.deepEqual((await map(out.id)).taken,[]);assert.deepEqual((await map(back.id)).taken,[])
      assert.equal((await reserve(key)).status,'cancelled','retry never revives cancelled seats')
      const one=(await rows("select public.flight_demo_reserve_seats($1,null,array['Demo one-way seat'],'0900000000',$2,$3,array[72],null) as k",[out.id,crypto.randomUUID(),out.price]))[0].k
      assert.deepEqual(one.legs[0].seats,['12F'])
      await rows('select public.flight_demo_cancel($1)',[one.id])
    })
    await t.test('all listed Demo airport pairs have stable inventory through 365 days',async()=>{
      await db.exec('reset role')
      assert.deepEqual((await rows('select iata from private.flight_demo_airports order by iata')).map(a=>a.iata),AIRPORTS.map(a=>a.iata).sort())
      const [{n}]=await rows("select count(*)::int as n from private.flight_demo_airports a cross join private.flight_demo_airports b where a.iata<>b.iata and jsonb_array_length(public.flight_demo_search(a.iata,b.iata,(now() at time zone 'Asia/Ho_Chi_Minh')::date+360))=7")
      assert.equal(n,AIRPORTS.length*(AIRPORTS.length-1),'all 462 directed airport pairs have flights')
      const date=(await rows("select ((now() at time zone 'Asia/Ho_Chi_Minh')::date+365)::text as d"))[0].d
      const search=async(from='SGN',to='HPH',day=date)=>(await rows('select public.flight_demo_search($1,$2,$3::date) as f',[from,to,day]))[0].f
      await as(null)
      const flights=await search();assert.equal(flights.length,7,'seven departures a day')
      assert.deepEqual(await search(' sgn ','hph'),flights,'IATA case and whitespace are normalized')
      await assert.rejects(search('SGN','XXX'),/invalid-airports/)
      await assert.rejects(search('SGN','SGN'),/invalid-airports/)
      await assert.rejects(db.query("select public.flight_demo_search('SGN','HPH',(now() at time zone 'Asia/Ho_Chi_Minh')::date+366)"),/invalid-flight-date/)
      await assert.rejects(db.query("select public.flight_demo_search('SGN','HPH',(now() at time zone 'Asia/Ho_Chi_Minh')::date-1)"),/invalid-flight-date/)
      await denied('select * from private.flight_demo_airports')
      await as('customer')
      const k=(await rows("select public.flight_demo_reserve($1,null,array['Demo coverage traveller'],'0900000000',$2,$3) as k",[flights[0].id,crypto.randomUUID(),flights[0].price]))[0].k
      const after=await search();assert.equal(after[0].id,flights[0].id);assert.equal(after[0].seats_left,71)
      assert.equal(after[0].price,flights[0].price)
      await rows('select public.flight_demo_confirm($1)',[k.id]);await rows('select public.flight_demo_cancel($1)',[k.id])
      assert.equal((await search())[0].seats_left,72)
      await db.exec('reset role')
      const oldDate=(await rows("select ((now() at time zone 'Asia/Ho_Chi_Minh')::date+364)::text as d"))[0].d
      const [{id:oldId}]=await rows("insert into public.flight_demo_departures(origin,destination,departs_at,arrives_at,price) values('SGN','HPH',($1::date+time '07:30') at time zone 'Asia/Ho_Chi_Minh',($1::date+time '09:10') at time zone 'Asia/Ho_Chi_Minh',1111111) returning id",[oldDate])
      const preserved=(await search('SGN','HPH',oldDate)).find(f=>f.id===oldId)
      assert.equal(preserved.price,1111111)
      assert.equal(Date.parse(preserved.arrives_at)-Date.parse(preserved.departs_at),100*60000,'existing flight times are preserved')
    })
    await t.test('Demo bus coverage serves every listed stop pair, persists seats and respects closed inventory',async()=>{
      await db.exec('reset role')
      await rows("update auth.users set email='bus-demo-99@foodtrip.example.test',raw_user_meta_data=jsonb_build_object('foodtrip_bus_demo','99') where id=$1",[users.stranger])
      const [{id:demo}]=await rows("insert into public.bus_operators(applicant_id,name,phone,address,status) values($1,'Nhà xe Demo 99 – Phủ tuyến','0900000000','Văn phòng Demo kiểm tra','approved') returning id",[users.stranger])
      await rows("insert into public.bus_members values($1,$2,'owner',now())",[demo,users.stranger])
      await rows("insert into public.bus_vehicles(operator_id,name,kind,layout,seat_count) select $1,'Xe mẫu Demo phủ tuyến',kind,layout,seat_count from public.bus_vehicles where active and seat_count>=10 order by seat_count desc limit 1",[demo])
      const [{n:stops}]=await rows('select count(*)::int as n from private.bus_demo_stops')
      assert.equal(stops,67)
      assert.deepEqual((await rows('select slug from private.bus_demo_stops order by slug')).map(s=>s.slug),GROUND_STOPS.map(s=>s.slug).sort())
      // One origin per statement, with statistics refreshed as the tables grow: a single statement plans
      // against empty tables and rescans every departure already created for that day.
      let covered=0
      for(const [i,{slug}] of (await rows('select slug from private.bus_demo_stops order by slug')).entries()){
        covered+=(await rows("select count(*)::int as n from private.bus_demo_stops b where b.slug<>$1 and jsonb_array_length(public.bus_search($1,b.slug,current_date+360))=7",[slug]))[0].n
        if(i<3||i%10===0)await db.exec('analyze public.bus_trips; analyze public.bus_routes; analyze public.bus_vehicles; analyze private.bus_demo_coverage')
      }
      assert.equal(covered,stops*(stops-1),'all 4422 directed pairs have persisted departures')
      const search=async(from='ho-chi-minh-city',to='hai-phong')=>(await rows('select public.bus_search($1,$2,current_date+360) as trips',[from,to]))[0].trips
      const trips=await search();assert.equal(trips.length,7,'seven departures a day')
      assert.equal((await search())[0].id,trips[0].id,'repeated search returns the same stored departure')
      const out=trips[0]
      const [{seat}]=await rows("select layout->'seats'->0->>'code' as seat from public.bus_trips where id=$1",[out.id])
      await as('customer')
      const ticket=(await rows("select public.bus_reserve($1,$2,'Demo coverage passenger','0900000000','online',$3,$4) as k",[out.id,[seat],crypto.randomUUID(),out.price]))[0].k
      assert.equal((await search())[0].seats_left,out.seats_left-1,'search reflects held seats')
      await db.exec('reset role')
      await rows("update public.bus_trips set status='closed' where id=$1",[out.id]);assert.equal((await search()).length,6,'closed trip is not recreated')
      const [{route_id:route}]=await rows('select route_id from public.bus_trips where id=$1',[out.id])
      await rows('update public.bus_routes set published=false where id=$1',[route]);assert.equal((await search()).length,0,'paused route remains paused')
      await rows("update public.bus_operators set status='suspended' where id=$1",[demo]);assert.equal((await search('hanoi','con-dao-pier')).length,0,'suspended operator stays suspended')
      assert.equal((await search('unknown-stop','hanoi')).length,0)
      assert.equal((await search('hanoi','hanoi')).length,0)
      assert.equal((await rows("select public.bus_search('hanoi','sapa',current_date+366) as t"))[0].t.length,0)
      assert.ok(ticket.id)
      await as('customer');await denied('select * from private.bus_demo_stops')
      await denied("select private.ensure_bus_demo_day('hanoi','sapa',current_date+1)")
    })
    await t.test('verified flight email uses final seats, checks ownership and suppresses superseded instructions',async()=>{
      await db.exec('reset role')
      await rows("update auth.users set email='flight-email@foodtrip.vn',email_confirmed_at=now(),raw_user_meta_data='{}' where id=$1",[users.customer])
      await as('customer')
      const date=(await rows("select ((now() at time zone 'Asia/Ho_Chi_Minh')::date+286)::text as d"))[0].d
      const out=(await rows("select public.flight_demo_search('SGN','HPH',$1) as f",[date]))[0].f[0]
      const back=(await rows("select public.flight_demo_search('HPH','SGN',$1::date+2) as f",[date]))[0].f[0]
      const k=(await rows("select public.flight_demo_reserve_seats($1,$2,array['Private passenger A','Private passenger B'],'0900000000',$3,$4,array[72,71],array[8,7]) as k",[out.id,back.id,crypto.randomUUID(),(out.price+back.price)*2]))[0].k
      await denied('select public.notification_email_flight_context($1,$2)',[crypto.randomUUID(),crypto.randomUUID()])
      const claim=async(kind)=>{
        await db.exec('reset role')
        return (await rows("update public.notifications set email_claim_token=gen_random_uuid(),email_claimed_at=now() where ref=$1 and kind=$2 returning *",[k.id,kind]))[0]
      }
      const context=async(n)=>{
        await db.exec('set role service_role')
        return (await rows('select public.notification_email_flight_context($1,$2) as c',[n.id,n.email_claim_token]))[0].c
      }
      const held=await claim('flight_demo.held');assert.equal(held.email_status,'pending')
      const snapshot=await context(held)
      assert.deepEqual(snapshot.context.legs.map(l=>l.seats),[['12F','12E'],['2B','2A']])
      assert.equal(snapshot.context.passenger_count,2)
      assert.doesNotMatch(JSON.stringify(snapshot),/Private passenger|0900000000/)
      await assert.rejects(rows('select public.notification_email_flight_context($1,$2)',[held.id,crypto.randomUUID()]),/email-claim-lost/)
      await as('customer');await rows('select public.flight_demo_confirm($1)',[k.id])
      assert.equal((await context(held)).skipped,'flight-state-superseded')
      const paid=await claim('flight_demo.paid');assert.equal((await context(paid)).context.payment_status,'paid')
      await as('customer');await rows('select public.flight_demo_cancel($1)',[k.id])
      const refund=await claim('flight_demo.refunded')
      assert.equal((await context(refund)).context.refund_amount,k.total_price)
      assert.equal((await context(paid)).context.payment_status,'refunded','payment receipt stays valid historical evidence')
      await db.exec('reset role')
      await rows('update auth.users set email_confirmed_at=null where id=$1',[users.customer])
      assert.equal((await context(refund)).skipped,'recipient-unverified-or-test')
      await db.exec('reset role')
      await rows('update auth.users set email_confirmed_at=now() where id=$1',[users.customer])
      await rows('update public.notifications set user_id=$2 where id=$1',[refund.id,users.stranger])
      assert.equal((await context(refund)).skipped,'flight-recipient-mismatch')
      await db.exec('reset role')
      await rows("update auth.users set raw_user_meta_data='{\"foodtrip_bus_demo\":\"fixture\"}' where id=$1",[users.customer])
      assert.equal((await rows('select private.flight_demo_email_allowed($1) as ok',[users.customer]))[0].ok,false)
      await rows("update auth.users set email='customer@example.test',email_confirmed_at=null,raw_user_meta_data='{}' where id=$1",[users.customer])
      assert.ok((await rows("select count(*)::int as n from public.notifications where kind like 'flight_demo.%' and email_error='demo-in-app-only'"))[0].n>0,'old suppressed events are not replayed')
    })
    await t.test('Demo bus small transfers preserve fares and confirm/refund only the actual 1/1000 payment',async()=>{
      await db.exec('reset role')
      await rows("update auth.users set email='bus-demo-98@foodtrip.example.test',raw_user_meta_data='{\"foodtrip_bus_demo\":\"98\"}' where id=$1",[users.stranger])
      const op=(await rows("insert into public.bus_operators(applicant_id,name,phone,address,status) values($1,'Demo small transfers','0900000000','QA Demo office','approved') returning id",[users.stranger]))[0].id
      await rows("insert into public.bus_members(operator_id,user_id,role) values($1,$2,'owner')",[op,users.stranger])
      const layout={decks:1,rows:1,cols:2,seats:[{code:'A1',deck:0,row:0,col:0},{code:'A2',deck:0,row:0,col:1}]}
      const vehicle=(await rows("insert into public.bus_vehicles(operator_id,name,kind,layout,seat_count) values($1,'Demo coach','seat',$2,2) returning id",[op,layout]))[0].id
      const makeRoute=async(from,to)=>(await rows("insert into public.bus_routes(operator_id,from_stop,to_stop,from_name,to_name,pickup,dropoff,duration_minutes,published) values($1,$2,$3,$2,$3,'QA pickup','QA dropoff',120,true) returning id",[op,from,to]))[0].id
      const makeTrip=async(route,days)=>(await rows("insert into public.bus_trips(route_id,vehicle_id,departs_at,price,layout,seat_count) values($1,$2,now()+make_interval(days=>$3),960000,$4,2) returning id",[route,vehicle,days,layout]))[0].id
      const out=await makeTrip(await makeRoute('hanoi','sapa'),5),back=await makeTrip(await makeRoute('sapa','hanoi'),7)
      const pay=async(code,amount,tx)=>{
        await db.exec('reset role')
        return (await rows("select public.apply_sepay_transfer($1,'QA-SMALL',false) as p",[{id:tx,transferAmount:amount,transferType:'in',content:code,accountNumber:'QA-SMALL'}]))[0].p
      }
      await as('customer')
      const g=(await rows("select public.bus_reserve_roundtrip($1,$2,array['A1'],array['A1'],'Demo payment guest','0900000000',$3,960000,960000) as g",[out,back,crypto.randomUUID()]))[0].g
      assert.equal(g.total_price,1920000);assert.equal(g.transfer_total,1920)
      assert.ok(g.tickets.every(k=>k.transfer_total===960&&k.total_price===960000))
      assert.equal((await pay(g.payment_code,1000,998001)).outcome,'underpaid')
      await as('customer');assert.equal((await rows('select public.bus_roundtrip_refund_quote($1) as q',[g.id]))[0].q.reason,'payment-in-progress')
      assert.equal((await pay(g.payment_code,920,998002)).outcome,'paid')
      assert.equal((await pay(g.payment_code,920,998002)).duplicate,true)
      await rows("update public.bus_trips set departs_at=now()-interval '1 hour' where id=any($1)",[[out,back]])
      assert.equal((await rows('select sum(amount)::int as amount from private.bus_settleable($1,current_date)',[op]))[0].amount,1920,'settlement uses actual collected funds')
      await rows("update public.bus_trips set departs_at=now()+case when id=$1 then interval '5 days' else interval '7 days' end where id=any($2)",[out,[out,back]])
      await as('customer')
      const q=(await rows('select public.bus_roundtrip_refund_quote($1) as q',[g.id]))[0].q
      assert.equal(q.refund,1920)
      const cancelled=(await rows("select public.bus_cancel_roundtrip_checked($1,'Demo small refund','QA BANK','0123456789','DEMO GUEST',$2) as g",[g.id,q.quote_token]))[0].g
      assert.equal(cancelled.refund_amount,1920)
      await as('admin')
      const refund=(await rows('select public.admin_bus_roundtrip_refunds() as r'))[0].r.find(r=>r.id===g.id)
      assert.equal(refund.refund_amount,1920)
      await rows("select public.admin_complete_bus_roundtrip_refund_checked($1,'QA-1920',$2)",[g.id,refund.refund_token])
      await as('customer')
      const k=(await rows("select public.bus_reserve($1,array['A1'],'Demo single guest','0900000000','online',$2,960000) as k",[out,crypto.randomUUID()]))[0].k
      assert.equal(k.transfer_total,960)
      assert.equal((await pay(k.payment_code,960,998003)).outcome,'paid')
      await as('customer');assert.equal((await rows('select public.bus_refund_quote($1) as q',[k.id]))[0].q.refund,960)
      await as('stranger');await rows("select public.bus_set_trip($1,'cancelled')",[out])
      await as('customer');assert.equal((await rows('select public.bus_ticket($1) as k',[k.id]))[0].k.refund_amount,960,'operator cancellation also uses the real small amount')
    })
    await t.test('hotel Demo transfers retain fares, secure the amount and refund actual money',async()=>{
      await db.exec('reset role');await rows("update private.settings set value='1000' where key='demo_hotel_transfer_divisor'")
      const room=(await rows("insert into public.room_inventory(property_id,name,capacity,nightly_price,quantity) values($1,'Demo small payment room',2,1000000,10) returning id",[property]))[0].id
      const make=async()=>(await rows("insert into public.bookings(user_id,hotel_place_id,hotel_name,room_key,room_name,price_per_night,check_in,check_out,nights,guests,total_price,guest_name,payment_status) values($1,'hotel-a','Hotel small payment',$2,'Demo room',1000000,current_date+10,current_date+11,1,1,1000000,'Demo hotel guest','pending') returning *",[users.customer,room]))[0]
      const b=await make();assert.equal(b.transfer_total,1000)
      await as('customer');await assert.rejects(rows('update public.bookings set transfer_total=1 where id=$1',[b.id]),/cannot be changed/)
      const pay=async(amount,tx)=>{await db.exec('reset role');return (await rows("select public.apply_sepay_transfer($1,'QA-HOTEL',false) as p",[{id:tx,transferAmount:amount,content:b.payment_code,transferType:'in',accountNumber:'QA-HOTEL'}]))[0].p}
      assert.equal((await pay(400,999101)).outcome,'underpaid')
      await as('customer');await assert.rejects(rows("update public.bookings set payment_status='cancelled' where id=$1",[b.id]),/payment-in-progress/)
      assert.equal((await pay(600,999102)).outcome,'paid')
      assert.equal((await pay(600,999102)).duplicate,true)
      await as('customer');const q=(await rows('select public.booking_refund_quote($1) as q',[b.id]))[0].q
      assert.equal(q.refund_amount,1000)
      await rows("select public.guest_cancel_booking($1,'QA cancel','QA BANK','0123456789','DEMO QA')",[b.id])
      await db.exec('reset role');assert.equal((await rows('select refund_amount::int from public.bookings where id=$1',[b.id]))[0].refund_amount,1000)
      const expiring=await make()
      await rows("select public.apply_sepay_transfer($1,'QA-HOTEL',false)",[{id:999103,transferAmount:400,content:expiring.payment_code,transferType:'in',accountNumber:'QA-HOTEL'}])
      await rows("update public.bookings set created_at=clock_timestamp()-interval '31 minutes' where id=$1",[expiring.id])
      await rows('select public.expire_unpaid_bookings()')
      assert.deepEqual((await rows('select payment_status,refund_status,refund_amount::int from public.bookings where id=$1',[expiring.id]))[0],{payment_status:'cancelled',refund_status:'pending',refund_amount:400})
      await rows("update private.settings set value='1' where key='demo_hotel_transfer_divisor'")
    })
    await t.test('bank-paid flight Demo requires bank receipts and real refund acknowledgement',async()=>{
      await db.exec('reset role');await rows("update private.settings set value='true' where key='demo_flight_bank'")
      await as('customer')
      const date=(await rows("select ((now() at time zone 'Asia/Ho_Chi_Minh')::date+310)::text as d"))[0].d
      const out=(await rows("select public.flight_demo_search('SGN','HPH',$1) as f",[date]))[0].f[0]
      const back=(await rows("select public.flight_demo_search('HPH','SGN',$1::date+2) as f",[date]))[0].f[0]
      const k=(await rows("select public.flight_demo_reserve_seats($1,$2,array['Bank flight guest'],'0900000000',$3,$4,array[72],array[71]) as k",[out.id,back.id,crypto.randomUUID(),out.price+back.price]))[0].k
      assert.equal(k.payment_mode,'bank_demo');assert.equal(k.transfer_total,Math.ceil(k.total_price/1000));assert.match(k.payment_code,/^FT[A-F0-9]{10}$/)
      await assert.rejects(rows('select public.flight_demo_confirm($1)',[k.id]),/bank-payment-required/)
      await assert.rejects(rows('select public.flight_demo_cancel_checked($1,$2)',[k.id,k.state_token]),/bank-cancel-required/)
      const pay=async(amount,tx,code=k.payment_code)=>{await db.exec('reset role');return (await rows("select public.apply_sepay_transfer($1,'QA-FLIGHT',false) as p",[{id:tx,transferAmount:amount,content:code,transferType:'in',accountNumber:'QA-FLIGHT'}]))[0].p}
      const first=Math.floor(k.transfer_total/2)
      assert.equal((await pay(first,999201)).outcome,'underpaid')
      await as('customer');await assert.rejects(rows("select public.flight_demo_cancel_bank($1,$2,'QA BANK','0123456789','DEMO QA')",[k.id,k.state_token]),/flight-booking-changed/)
      assert.equal((await pay(k.transfer_total-first,999202)).outcome,'paid')
      assert.equal((await pay(k.transfer_total-first,999202)).duplicate,true)
      await as('customer');const paid=(await rows('select public.flight_demo_ticket($1) as k',[k.id]))[0].k
      assert.equal(paid.bank_received,k.transfer_total);assert.equal(paid.payment_status,'paid')
      const cancelled=(await rows("select public.flight_demo_cancel_bank($1,$2,'QA BANK','0123456789','DEMO QA') as k",[k.id,paid.state_token]))[0].k
      assert.equal(cancelled.refund_status,'pending');assert.equal(cancelled.payment_status,'paid');assert.equal(cancelled.refund_amount,k.transfer_total)
      await denied('select public.admin_flight_demo_refunds()')
      await as('admin');let refund=(await rows('select public.admin_flight_demo_refunds() as r'))[0].r.find(r=>r.id===k.id)
      await as('customer');await rows("select public.flight_demo_refund_account($1,'QA BANK','9988776655','DEMO QA')",[k.id])
      await as('admin');await assert.rejects(rows("select public.admin_complete_flight_demo_refund($1,'QA-REAL-REFUND',$2)",[k.id,refund.refund_token]),/refund-changed/)
      refund=(await rows('select public.admin_flight_demo_refunds() as r'))[0].r.find(r=>r.id===k.id)
      await rows("select public.admin_complete_flight_demo_refund($1,'QA-REAL-REFUND',$2)",[k.id,refund.refund_token])
      await rows("select public.admin_complete_flight_demo_refund($1,'QA-REAL-REFUND',$2)",[k.id,refund.refund_token])
      await as('customer');assert.equal((await rows('select public.flight_demo_ticket($1) as k',[k.id]))[0].k.payment_status,'refunded')
      assert.deepEqual((await rows('select public.flight_demo_notifications($1) as n',[k.id]))[0].n.map(n=>n.kind),['flight_demo.held','flight_demo.paid','flight_demo.refund_pending','flight_demo.refunded'])
      const expiring=(await rows("select public.flight_demo_reserve_seats($1,null,array['Expired bank guest'],'0900000000',$2,$3,array[72],null) as k",[out.id,crypto.randomUUID(),out.price]))[0].k
      assert.equal((await pay(100,999203,expiring.payment_code)).outcome,'underpaid')
      await rows("update public.flight_demo_bookings set hold_until=clock_timestamp()-interval '1 second' where id=$1",[expiring.id]);await rows('select private.flight_demo_expire()')
      await as('customer');const expired=(await rows('select public.flight_demo_ticket($1) as k',[expiring.id]))[0].k
      assert.equal(expired.status,'expired');assert.equal(expired.refund_amount,100);assert.equal(expired.refund_status,'pending')
      assert.equal((await pay(10,999204,expiring.payment_code)).outcome,'seats-gone')
      await as('customer');assert.equal((await rows('select public.flight_demo_ticket($1) as k',[expiring.id]))[0].k.refund_amount,110)
      await db.exec('reset role');await rows("update private.settings set value='false' where key='demo_flight_bank'")
    })
    await t.test('email queue leases, frozen retries, stale tour events and admin diagnostics',async()=>{
      await as('customer')
      await denied('select * from public.claim_notification_emails_v2(10)')
      await denied('select public.admin_notification_email_status()')
      await denied("select public.finish_notification_email($1,$2,'sent')",[crypto.randomUUID(),crypto.randomUUID()])
      await db.exec('reset role')
      const [{n:stale}]=await rows("select count(*)::int as n from public.notifications n where kind='tour.requested' and private.notification_email_skip_reason(n)='tour-state-superseded'")
      assert.ok(stale>0,'already cancelled/confirmed tour requests are not emailed late')
      const [{n:receipt}]=await rows("select count(*)::int as n from public.notifications n where kind='tour.paid' and private.notification_email_skip_reason(n) is null")
      assert.ok(receipt>0,'payment receipts remain valid historical evidence')
      await rows("update public.notifications set email_status='skipped' where email_status='pending'")
      await rows("insert into public.notifications(user_id,kind,title,body) select $1,'qa.email','Email test','No delivery' from generate_series(1,12)",[users.customer])
      await db.exec('set role service_role')
      await denied('select * from public.claim_notification_emails(10)')
      const batch=await rows('select * from public.claim_notification_emails_v2(999)')
      assert.equal(batch.length,10,'bounded batch fits worker execution time')
      const second=await rows('select * from public.claim_notification_emails_v2(10)')
      assert.equal(second.length,2)
      assert.equal(new Set([...batch,...second].map(n=>n.id)).size,12,'active claims never overlap')
      const n=batch[0],payload={to:'qa@foodtrip.vn',html:'<p>Frozen payload</p>',subject:'A'}
      const prep=async(token,data)=>(await rows('select public.prepare_notification_email($1,$2,$3) as p',[n.id,token,data]))[0].p
      assert.deepEqual((await prep(n.email_claim_token,payload)).payload,payload)
      assert.deepEqual((await prep(n.email_claim_token,{...payload,subject:'Changed'})).payload,payload)
      await db.exec('reset role')
      await rows("update public.notifications set email_claimed_at=now()-interval '6 minutes' where id=$1",[n.id])
      await db.exec('set role service_role')
      const [retry]=await rows('select * from public.claim_notification_emails_v2(10)')
      assert.equal(retry.id,n.id);assert.notEqual(retry.email_claim_token,n.email_claim_token)
      await assert.rejects(prep(n.email_claim_token,payload),/email-claim-lost/)
      assert.equal((await rows("select public.finish_notification_email($1,$2,'sent',null,'old-worker') as ok",[n.id,n.email_claim_token]))[0].ok,false)
      assert.deepEqual((await prep(retry.email_claim_token,payload)).payload,payload)
      assert.equal((await rows("select public.finish_notification_email($1,$2,'sent',null,'provider-accepted-id') as ok",[n.id,retry.email_claim_token]))[0].ok,true)
      await db.exec('reset role')
      assert.equal((await rows('select email_provider_id from public.notifications where id=$1',[n.id]))[0].email_provider_id,'provider-accepted-id')
      await rows("update public.notifications set email_claimed_at=null,email_first_attempt_at=now()-interval '24 hours' where id=$1",[second[0].id])
      await db.exec('set role service_role');assert.equal((await rows('select * from public.claim_notification_emails_v2(10)')).length,0)
      await db.exec('reset role')
      assert.equal((await rows('select email_status from public.notifications where id=$1',[second[0].id]))[0].email_status,'failed')
      await as('admin');assert.ok((await rows('select public.admin_notification_email_status() as s'))[0].s.accepted>=1)
    })
  } finally {
    await db.close()
  }
})
