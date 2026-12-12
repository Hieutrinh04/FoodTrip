#!/bin/sh
# Runs inside the supabase_db_Tripfood container for scripts/load-demo-data.ps1.
# The target URL and the demo password arrive as DEMO_DB_URL / DEMO_PASSWORD.
#   load-demo-data.sh <file in /tmp> [pw]   run one SQL file (pw: set the demo password first)
#   load-demo-data.sh --summary             print what the project now holds
set -eu
if [ "$1" = "--summary" ]; then
  psql "$DEMO_DB_URL" -X -At -c "select (select count(*) from auth.users where email like '%@demo.example.test') || ' tài khoản demo, ' || (select count(*) from public.properties where inventory_enabled) || ' cơ sở mở bán, ' || (select count(*) from public.tours where published) || ' tour đã công bố, ' || (select count(*) from public.community_posts) || ' bài viết'"
  exit 0
fi
if [ "${2:-}" = "pw" ]; then
  { echo "select set_config('demo.password', :'pw', false);"; cat "/tmp/$1"; } \
    | psql "$DEMO_DB_URL" -X -q -v ON_ERROR_STOP=1 -v pw="$DEMO_PASSWORD" -f - >/dev/null
else
  psql "$DEMO_DB_URL" -X -q -v ON_ERROR_STOP=1 -f "/tmp/$1" >/dev/null
fi
