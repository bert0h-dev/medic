-- Permisos de medic_app sobre los esquemas de módulo (staging y drizzle quedan fuera: solo el rol de migración).
-- Las tablas las crea el rol dueño del proyecto Neon (ADR-010); los privilegios por defecto cubren las que
-- se creen después. El RLS de cada tabla se declara en la migración de su módulo.

GRANT USAGE ON SCHEMA identidad TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA identidad GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA identidad GRANT USAGE, SELECT ON SEQUENCES TO medic_app;--> statement-breakpoint

GRANT USAGE ON SCHEMA organizacion TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA organizacion GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA organizacion GRANT USAGE, SELECT ON SEQUENCES TO medic_app;--> statement-breakpoint

GRANT USAGE ON SCHEMA catalogos TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA catalogos GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA catalogos GRANT USAGE, SELECT ON SEQUENCES TO medic_app;--> statement-breakpoint

GRANT USAGE ON SCHEMA pacientes TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA pacientes GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA pacientes GRANT USAGE, SELECT ON SEQUENCES TO medic_app;--> statement-breakpoint

GRANT USAGE ON SCHEMA medicos TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA medicos GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA medicos GRANT USAGE, SELECT ON SEQUENCES TO medic_app;--> statement-breakpoint

GRANT USAGE ON SCHEMA agenda TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA agenda GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA agenda GRANT USAGE, SELECT ON SEQUENCES TO medic_app;--> statement-breakpoint

GRANT USAGE ON SCHEMA expediente TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA expediente GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA expediente GRANT USAGE, SELECT ON SEQUENCES TO medic_app;--> statement-breakpoint

GRANT USAGE ON SCHEMA firma TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA firma GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA firma GRANT USAGE, SELECT ON SEQUENCES TO medic_app;--> statement-breakpoint

GRANT USAGE ON SCHEMA caja TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA caja GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA caja GRANT USAGE, SELECT ON SEQUENCES TO medic_app;--> statement-breakpoint

GRANT USAGE ON SCHEMA facturacion TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA facturacion GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA facturacion GRANT USAGE, SELECT ON SEQUENCES TO medic_app;--> statement-breakpoint

GRANT USAGE ON SCHEMA notificaciones TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA notificaciones GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA notificaciones GRANT USAGE, SELECT ON SEQUENCES TO medic_app;--> statement-breakpoint

GRANT USAGE ON SCHEMA auditoria TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA auditoria GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA auditoria GRANT USAGE, SELECT ON SEQUENCES TO medic_app;--> statement-breakpoint

GRANT USAGE ON SCHEMA plataforma TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA plataforma GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA plataforma GRANT USAGE, SELECT ON SEQUENCES TO medic_app;--> statement-breakpoint

GRANT USAGE ON SCHEMA reportes TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA reportes GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO medic_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA reportes GRANT USAGE, SELECT ON SEQUENCES TO medic_app;
