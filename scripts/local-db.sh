#!/usr/bin/env bash
# Starts a local PostgreSQL (with PostGIS) for development/tests WITHOUT the
# Supabase CLI, creates beenthere_dev and beenthere_test, and applies the shim +
# migrations. Requires PostgreSQL 15+ and PostGIS 3 installed on this machine.
# (If you have Docker, `supabase start` is the closer-to-production option.)
set -euo pipefail
PGPORT="${PGPORT:-5432}"
if ! pg_isready -h localhost -p "$PGPORT" >/dev/null 2>&1; then
  if command -v pg_ctlcluster >/dev/null; then
    ver=$(ls /usr/lib/postgresql | sort -n | tail -1)
    pg_ctlcluster "$ver" main start || service postgresql start
  else
    echo "Start PostgreSQL on port $PGPORT first." >&2; exit 1
  fi
fi
run_psql() { if [ "$(id -u)" = "0" ]; then printf '%s\n' "$1" | su postgres -c "psql -v ON_ERROR_STOP=1 -p $PGPORT -q"; else printf '%s\n' "$1" | psql -v ON_ERROR_STOP=1 -h localhost -p "$PGPORT" -U postgres -q; fi; }
run_psql "do \$\$ begin if not exists (select 1 from pg_roles where rolname='beenthere') then create role beenthere login superuser password 'beenthere'; end if; end \$\$;"
for db in beenthere_dev beenthere_test; do
  if [ "$(id -u)" = "0" ]; then exists=$(su postgres -c "psql -p $PGPORT -tAc \"select 1 from pg_database where datname='$db'\""); else exists=$(psql -h localhost -p "$PGPORT" -U postgres -tAc "select 1 from pg_database where datname='$db'"); fi
  [ "$exists" = "1" ] || run_psql "create database $db owner beenthere"
done
DATABASE_URL="postgres://beenthere:beenthere@localhost:$PGPORT/beenthere_dev" node scripts/migrate.mjs --shim
echo "Local databases ready:"
echo "  DATABASE_URL=postgres://beenthere:beenthere@localhost:$PGPORT/beenthere_dev"
echo "  TEST_DATABASE_URL=postgres://beenthere:beenthere@localhost:$PGPORT/beenthere_test"
