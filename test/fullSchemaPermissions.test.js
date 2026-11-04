import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

// Every migration, replayed in order on a real in-memory PostgreSQL. Only what
// hosted Supabase provides is stubbed (auth, storage, pg_cron); no remote data.
const MIGRATIONS = new URL('../supabase/migrations/', import.meta.url)
const SUPABASE_STUBS = `
  create role anon; create role authenticated; create role service_role;
  create schema auth; create schema storage; create schema extensions; create schema cron;
  create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz, banned_until timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select current_user::text $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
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
  } finally {
    await db.close()
  }
})
