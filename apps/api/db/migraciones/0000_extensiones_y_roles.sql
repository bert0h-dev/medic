-- Extensiones usadas por el modelo de datos (búsqueda, exclusión de traslapes, cifrado, texto sin mayúsculas).
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS unaccent;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pgcrypto;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS citext;--> statement-breakpoint

-- Rol de la aplicación: sin BYPASSRLS, para que RLS le aplique siempre (ADR-002).
-- Se crea sin contraseña; `pnpm db:migrate` la asigna desde DATABASE_URL.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'medic_app') THEN
    CREATE ROLE medic_app WITH LOGIN NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END
$$;--> statement-breakpoint

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
