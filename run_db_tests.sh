#!/usr/bin/env bash
# Runs the schema + RLS tests against a throw-away local PostgreSQL database (never a real project).
# Usage: sudo ./run_db_tests.sh   (needs a local Postgres server with citext + pgcrypto)
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
DB=antalks_test
PSQL="psql -X -q -v ON_ERROR_STOP=1 -U postgres -h /var/run/postgresql"
su postgres -c "psql -X -q -c 'drop database if exists $DB' -c 'create database $DB'" >/dev/null
for r in anon authenticated service_role; do
  su postgres -c "psql -X -q -tAc \"select 1 from pg_roles where rolname='$r'\"" | grep -q 1 && su postgres -c "psql -X -q -c 'drop owned by $r' -d $DB" >/dev/null 2>&1 || true
done
run() { su postgres -c "psql -X -q -v ON_ERROR_STOP=1 -d $DB -f $1" ; }
# roles are cluster-wide: create only if missing
su postgres -c "psql -X -q -d $DB" <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
SQL
sed -e '/^create role/d' "$DIR/00_mock_supabase.sql" > /tmp/00_mock_noroles.sql
chmod 644 /tmp/00_mock_noroles.sql "$DIR"/../schema.sql "$DIR"/02_rls_tests.sql
run /tmp/00_mock_noroles.sql
run "$DIR/../schema.sql"
run "$DIR/02_rls_tests.sql" 2>&1
