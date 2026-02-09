#!/bin/bash
set -e

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    -- Create keycloak database for Keycloak service
    CREATE DATABASE keycloak;
    GRANT ALL PRIVILEGES ON DATABASE keycloak TO postgres;

    -- Create chat database for application
    CREATE DATABASE chat;
    GRANT ALL PRIVILEGES ON DATABASE chat TO postgres;
EOSQL

echo "Databases created successfully!"
