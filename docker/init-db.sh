#!/bin/sh
set -eu

# Creates both application databases on first PostgreSQL initialization (D1).
# PostgreSQL only executes scripts in /docker-entrypoint-initdb.d/ when the data
# volume is empty. For an existing volume, create missing databases manually:
#   docker compose exec postgres psql -U "$DB_USERNAME" -d auth_db -c "CREATE DATABASE driving_school;"

AUTH_DB="${AUTH_DB_NAME:-auth_db}"
APP_DB="${APP_DB_NAME:-driving_school}"

validate_db_name() {
  case "$1" in
    ''|*[!a-zA-Z0-9_]*|[0-9]*)
      echo "ERROR: Invalid database identifier: '$1'" >&2
      exit 1
      ;;
  esac
}

create_db_if_missing() {
  db="$1"
  validate_db_name "$db"
  exists="$(psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '${db}'")"
  if [ "$exists" = "1" ]; then
    echo "Database '${db}' already exists — skipping."
  else
    echo "Creating database '${db}'..."
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres -c "CREATE DATABASE \"${db}\";"
  fi
}

create_db_if_missing "$AUTH_DB"
create_db_if_missing "$APP_DB"
