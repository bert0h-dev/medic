ALTER TABLE organizacion.tenant ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE organizacion.tenant FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY aislamiento ON organizacion.tenant
  USING (id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE organizacion.sede ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE organizacion.sede FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY aislamiento ON organizacion.sede
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE organizacion.area ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE organizacion.area FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY aislamiento ON organizacion.area
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE organizacion.recurso ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE organizacion.recurso FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY aislamiento ON organizacion.recurso
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE organizacion.configuracion_sede ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE organizacion.configuracion_sede FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY aislamiento ON organizacion.configuracion_sede
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
