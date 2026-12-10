#!/bin/sh
set -eu
# One persisted app credential lets a clean checkout boot without any sample password.
credential=/run/app-credentials/spring.datasource.password
if [ ! -s "$credential" ]; then
    umask 077
    head -c 36 /dev/urandom | base64 | tr -d '\n' > "$credential.new"
    chown postgres:10001 "$credential.new"
    chmod 0440 "$credential.new"
    mv "$credential.new" "$credential"
fi
# Only Postgres needs the bootstrap superuser credential, at initial cluster creation.
umask 077
head -c 36 /dev/urandom | base64 > /run/postgres-bootstrap
chown postgres:postgres /run/postgres-bootstrap
chmod 0400 /run/postgres-bootstrap
umask 022
exec docker-entrypoint.sh postgres
