#!/usr/bin/env bash
# Jalankan: bash supabase/tests/run.sh  (perlukan PostgreSQL tempatan; PGHOST/PGPORT/PGUSER)
set -euo pipefail
cd "$(dirname "$0")/.."
DB=skw_test
psql -q -c "drop database if exists $DB" -c "create database $DB" >/dev/null
P="psql -q -v ON_ERROR_STOP=1 -d $DB"
$P -f tests/00_supabase_stub.sql
for f in migrations/*.sql; do echo "== $f"; $P -f "$f"; done
$P -f tests/01_rls_tests.sql
