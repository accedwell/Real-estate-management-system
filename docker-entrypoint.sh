#!/bin/sh
# Starts Tomcat for REMS on any Docker host (Render, Hugging Face, Railway, Fly.io...).
#  * Listens on $PORT when the platform sets one (default 8080).
#  * Optionally starts a built-in PostgreSQL when REMS_BUILTIN_DB=1 and no external
#    database is configured (used by the Hugging Face image).
set -e

PORT="${PORT:-8080}"
CONF="$CATALINA_HOME/conf/server.xml"

# HTTP connector: platform port, a modest thread pool for a small container, and
# timeouts so slow clients cannot tie up every thread.
sed -i \
    -e "s#<Connector port=\"[0-9]*\" protocol=\"HTTP/1.1\"#<Connector port=\"$PORT\" protocol=\"HTTP/1.1\" maxThreads=\"60\" minSpareThreads=\"4\" acceptCount=\"100\" keepAliveTimeout=\"20000\"#" \
    -e 's#<Server port="8005"#<Server port="-1"#' \
    "$CONF"

if [ "${REMS_BUILTIN_DB:-0}" = "1" ] && [ -z "$DATABASE_URL" ] && [ -z "$REMS_DB_URL" ]; then
    PGBIN=$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)
    export PGDATA=/tmp/pgdata
    if [ ! -f "$PGDATA/PG_VERSION" ]; then
        echo "REMS: initialising built-in PostgreSQL..."
        "$PGBIN/initdb" -D "$PGDATA" -U postgres --auth=trust -E UTF8 > /tmp/initdb.log 2>&1
    fi
    rm -f "$PGDATA/postmaster.pid"   # stale lock left by an unclean stop
    "$PGBIN/pg_ctl" -D "$PGDATA" -l /tmp/postgres.log -w -t 60 \
        -o "-c listen_addresses=localhost -p 5432 -k /tmp" start
    if ! "$PGBIN/psql" -h localhost -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname='rems'" | grep -q 1; then
        "$PGBIN/createdb" -h localhost -U postgres rems
    fi
    export REMS_DB_URL="jdbc:postgresql://localhost:5432/rems"
    export REMS_DB_USER="postgres"
    export REMS_DB_PASSWORD="local"
    echo "REMS: built-in PostgreSQL is running."
elif [ -n "$DATABASE_URL" ] || [ -n "$REMS_DB_URL" ]; then
    echo "REMS: using the external database from the environment."
else
    echo "REMS: WARNING - no DATABASE_URL or REMS_DB_URL is set; pages that need data will fail."
fi

echo "REMS: starting Tomcat on port $PORT"
exec catalina.sh run
