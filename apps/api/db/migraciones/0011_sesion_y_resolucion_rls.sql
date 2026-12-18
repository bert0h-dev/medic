ALTER TABLE "identidad"."rol" ADD COLUMN "inactividad_min" integer DEFAULT 15 NOT NULL;--> statement-breakpoint
ALTER TABLE "identidad"."sesion" ADD COLUMN "segundo_factor_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "identidad"."rol" ADD CONSTRAINT "rol_inactividad_min_check" CHECK ("identidad"."rol"."inactividad_min" > 0);--> statement-breakpoint
-- Resolución previa al tenant (ADR-011): el login y el middleware de sesión aún no conocen app.tenant_id.
-- Cada política solo abre UNA fila, identificada por un valor local a la transacción (slug / hash del token).
CREATE POLICY resolver_slug ON organizacion.tenant FOR SELECT
  USING (slug = nullif(current_setting('app.tenant_slug', true), ''));--> statement-breakpoint
CREATE POLICY resolver_token ON identidad.sesion FOR SELECT
  USING (token_hash = nullif(current_setting('app.token_hash', true), ''));--> statement-breakpoint
-- Inactividad por rol: 30 min en administración y auditoría, 15 en el resto (default).
-- Como en 0009, FORCE se quita solo durante el UPDATE de filas de sistema (el dueño no tiene tenant aquí).
ALTER TABLE identidad.rol NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
UPDATE identidad.rol SET inactividad_min = 30 WHERE tenant_id IS NULL AND codigo IN ('administrador', 'auditor');--> statement-breakpoint
ALTER TABLE identidad.rol FORCE ROW LEVEL SECURITY;
