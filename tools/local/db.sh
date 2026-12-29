#!/bin/bash
# A throwaway PostgreSQL for tests on port 55432.
B=${PGBIN:-/usr/lib/postgresql/16/bin}; D=${PGDATA_LOCAL:-/tmp/library-pg}
run() { if [ "$(id -u)" = 0 ]; then chown postgres "$(dirname $D)/library-pg" 2>/dev/null; su postgres -s /bin/bash -c "$1"; else bash -c "$1"; fi; }
if [ ! -d $D/base ]; then mkdir -p $D; [ "$(id -u)" = 0 ] && chown postgres $D; run "$B/initdb -D $D -U postgres -A trust -E UTF8 --locale=C >/dev/null"; fi
run "$B/pg_ctl -D $D -o '-p 55432 -k /tmp -c max_connections=80 -c fsync=off' -l $D/log -w start" >/dev/null; $B/psql -h 127.0.0.1 -p 55432 -U postgres -tc "select 1 from pg_database where datname='library'" | grep -q 1 || $B/createdb -h 127.0.0.1 -p 55432 -U postgres library
