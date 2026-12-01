#!/bin/sh
set -eu

: "${TGG_COORDINATION_DB_PASSWORD:?TGG_COORDINATION_DB_PASSWORD is required}"
psql --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  --set coord_password="$TGG_COORDINATION_DB_PASSWORD" <<'SQL'
SELECT format('CREATE ROLE tgg_coordination LOGIN PASSWORD %L', :'coord_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tgg_coordination')
\gexec

SELECT 'CREATE DATABASE tgg_coordination OWNER tgg_coordination'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'tgg_coordination')
\gexec
SQL
