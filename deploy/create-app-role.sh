#!/bin/sh
set -eu
export APP_ROLE_PASSWORD="$(cat /run/app-credentials/spring.datasource.password)"
psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --set ON_ERROR_STOP=1 <<'SQL'
\getenv app_password APP_ROLE_PASSWORD
CREATE ROLE storefront_app LOGIN PASSWORD :'app_password';
GRANT CONNECT ON DATABASE storefront TO storefront_app;
GRANT USAGE, CREATE ON SCHEMA public TO storefront_app;
SQL
