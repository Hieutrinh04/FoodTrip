#!/bin/sh
# Runs inside the supabase_db_Tripfood container for scripts/backup-local-db.ps1
# and scripts/restore-local-db.ps1. LOCAL database only.
#   local-db-backup.sh backup    write /tmp/tripfood-backup/{app,accounts}.dump
#   local-db-backup.sh restore   replace the data with /tmp/tripfood-backup/*.dump
#   local-db-backup.sh counts    print the main row counts
# What is saved: every table in the public and private schemas (places,
# partners, rooms, tours, bookings, posts, comments, notifications, settings…)
# and the accounts (auth.users, auth.identities). The schema itself comes from
# supabase/migrations, so a restore expects the same migrations applied.
set -eu
dir=/tmp/tripfood-backup
db="-U supabase_admin -d postgres"

counts() {
  psql $db -X -At -c "select 'tài khoản ' || (select count(*) from auth.users) || ', bài viết ' || (select count(*) from public.community_posts) || ', bình luận ' || (select count(*) from public.community_comments) || ', cơ sở lưu trú ' || (select count(*) from public.properties) || ', tour ' || (select count(*) from public.tours) || ', đơn đặt phòng ' || (select count(*) from public.bookings) || ', đơn tour ' || (select count(*) from public.tour_reservations)"
}

case "$1" in
  backup)
    mkdir -p "$dir"
    pg_dump $db -Fc --data-only --schema=public --schema=private -f "$dir/app.dump"
    pg_dump $db -Fc --data-only --table=auth.users --table=auth.identities -f "$dir/accounts.dump"
    counts
    ;;
  restore)
    [ -f "$dir/app.dump" ] && [ -f "$dir/accounts.dump" ] || { echo "Thiếu file sao lưu trong $dir" >&2; exit 1; }
    # One transaction: empty the saved tables, load both files, or change nothing.
    {
      echo "begin;"
      echo "set client_min_messages = warning;"
      psql $db -X -At -c "select 'truncate table ' || string_agg(format('%I.%I', schemaname, tablename), ', ') || ', auth.users restart identity cascade;' from pg_tables where schemaname in ('public', 'private')"
      pg_restore --data-only --disable-triggers -f - "$dir/accounts.dump"
      pg_restore --data-only --disable-triggers -f - "$dir/app.dump"
      echo "commit;"
    } | psql $db -X -q -v ON_ERROR_STOP=1 >/dev/null
    counts
    ;;
  counts) counts ;;
  *) echo "usage: $0 backup|restore|counts" >&2; exit 2 ;;
esac
