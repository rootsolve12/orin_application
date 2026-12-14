#!/usr/bin/env bash
# For each test file, applies every migration to a fresh throwaway database on a local Postgres
# and runs the test. Usage: PGHOST=/tmp/pg PGPORT=54329 PGUSER=postgres scripts/test-db.sh
set -euo pipefail
cd "$(dirname "$0")/../supabase"
DB=${ORIN_TEST_DB:-orin_test}
for t in tests/*_test.sql; do
  echo "Running $t"
  psql -v ON_ERROR_STOP=1 -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
  psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/supabase_stub.sql
  for f in migrations/*.sql; do
    psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$f"
  done
  psql -v ON_ERROR_STOP=1 -q -o /dev/null -d "$DB" -f "$t"
done
echo "All Orin database rule tests passed"
