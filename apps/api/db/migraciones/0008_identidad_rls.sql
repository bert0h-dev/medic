-- RLS de identidad. permiso es catálogo global: sin RLS, solo lectura para medic_app.
ALTER TABLE identidad.usuario ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE identidad.usuario FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY aislamiento ON identidad.usuario
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE identidad.sesion ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE identidad.sesion FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY aislamiento ON identidad.sesion
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE identidad.usuario_rol ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE identidad.usuario_rol FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY aislamiento ON identidad.usuario_rol
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
-- rol y rol_permiso: tenant_id NULL = fila de sistema. El tenant la ve (lectura) pero solo escribe lo suyo.
ALTER TABLE identidad.rol ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE identidad.rol FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY lectura ON identidad.rol FOR SELECT
  USING (tenant_id IS NULL OR tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY aislamiento ON identidad.rol
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE identidad.rol_permiso ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE identidad.rol_permiso FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY lectura ON identidad.rol_permiso FOR SELECT
  USING (tenant_id IS NULL OR tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY aislamiento ON identidad.rol_permiso
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON identidad.permiso FROM medic_app;
