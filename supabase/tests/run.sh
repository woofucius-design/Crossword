#!/usr/bin/env bash
# Tries the migrations against a throwaway Postgres on this machine. Nothing outside
# a temporary folder is touched. With --keep, leaves it running and prints where.
set -euo pipefail
cd "$(dirname "$0")/.."
bin=$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)
dir=$(mktemp -d)
# Postgres won't run as root.
as=(); if [ "$(id -u)" = 0 ]; then chown postgres "$dir"; as=(runuser -u postgres --); fi
stop() { "${as[@]}" "$bin/pg_ctl" -D "$dir/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"; }
[ "${1:-}" = --keep ] || trap stop EXIT
"${as[@]}" "$bin/initdb" -D "$dir/data" -U postgres -A trust >/dev/null
"${as[@]}" "$bin/pg_ctl" -D "$dir/data" -o "-c listen_addresses='' -k $dir -c fsync=off" -w start >/dev/null
sql() { psql -h "$dir" -U postgres -v ON_ERROR_STOP=1 -q "$@"; }
sql -f tests/setup.sql
for f in migrations/*.sql; do sql -f "$f"; done
if [ "${1:-}" = --keep ]; then echo "$dir"; exit; fi
{ sql -t -A -f tests/packs.sql; sql -t -A -f tests/gifts.sql; sql -t -A -f tests/six.sql; sql -t -A -f tests/feedback.sql; } 2>&1 | sed -n 's/.*NOTICE:  //p; /ERROR\|FAILED/p' | tee "$dir/out" | grep -v '^ok' || true
echo "$(grep -c '^ok' "$dir/out") ok"
! grep -q 'ERROR\|FAILED' "$dir/out"
