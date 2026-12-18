ALTER TABLE plataforma.folio_secuencia ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE plataforma.folio_secuencia FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY aislamiento ON plataforma.folio_secuencia
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
