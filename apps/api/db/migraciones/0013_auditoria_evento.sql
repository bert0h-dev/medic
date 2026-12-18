-- Bitácora de auditoría (docs/arquitectura/02-modelo-de-datos.md §4.13, 03 §6). SQL manual (ADR-003):
-- Drizzle no modela tablas particionadas, grants por columna ni triggers.
CREATE TABLE auditoria.evento (
  id uuid NOT NULL,
  tenant_id uuid NOT NULL,
  ocurrido_en timestamptz NOT NULL,
  usuario_id uuid,
  roles text[],
  sede_id uuid,
  ip inet,
  user_agent text,
  sesion_id uuid,
  accion text NOT NULL,
  entidad text,
  entidad_id uuid,
  paciente_id uuid,
  antes jsonb,
  despues jsonb,
  motivo text,
  -- Sellado (job auditoria.sellar): orden de la cadena por tenant y hashes
  secuencia bigint,
  hash_previo text,
  hash text,
  sellado_en timestamptz,
  PRIMARY KEY (id, ocurrido_en)
) PARTITION BY RANGE (ocurrido_en);--> statement-breakpoint
-- Un índice único debe incluir la clave de partición (ocurrido_en): la unicidad de (tenant_id, secuencia)
-- la garantiza el candado del sellado y la detecta el verificador (huecos / previo incoherente).
CREATE INDEX evento_tenant_secuencia_idx ON auditoria.evento (tenant_id, secuencia);--> statement-breakpoint
CREATE INDEX evento_pendientes_idx ON auditoria.evento (tenant_id, id) WHERE hash IS NULL;--> statement-breakpoint
CREATE INDEX evento_paciente_idx ON auditoria.evento (tenant_id, paciente_id, ocurrido_en);--> statement-breakpoint
CREATE INDEX evento_usuario_idx ON auditoria.evento (tenant_id, usuario_id, ocurrido_en);--> statement-breakpoint

-- Partición DEFAULT: un insert nunca falla aunque falte la partición del mes.
CREATE TABLE auditoria.evento_default PARTITION OF auditoria.evento DEFAULT;--> statement-breakpoint
-- Las particiones también llevan RLS forzado (ADR-002 punto 6): un acceso directo a una partición, sin
-- política propia, no devuelve filas (y medic_app tampoco tiene grants sobre ellas).
ALTER TABLE auditoria.evento_default ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE auditoria.evento_default FORCE ROW LEVEL SECURITY;--> statement-breakpoint

-- Crea (idempotente) las particiones del mes actual y de los siguientes `meses` (en UTC).
-- SECURITY DEFINER: el rol de la app no es dueño de la tabla. Falla si la DEFAULT ya tiene filas del rango.
CREATE FUNCTION auditoria.crear_particiones(meses int) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  base timestamp;
  i int;
BEGIN
  FOR i IN 0..meses LOOP
    -- el mes se calcula sobre el reloj UTC (timestamp sin zona) para no depender de la zona de la sesión
    base := date_trunc('month', now() AT TIME ZONE 'UTC') + make_interval(months => i);
    EXECUTE format(
      'CREATE TABLE IF NOT EXISTS auditoria.%I PARTITION OF auditoria.evento FOR VALUES FROM (%L) TO (%L)',
      'evento_' || to_char(base, 'YYYY_MM'),
      base AT TIME ZONE 'UTC',
      (base + interval '1 month') AT TIME ZONE 'UTC'
    );
    EXECUTE format('ALTER TABLE auditoria.%I ENABLE ROW LEVEL SECURITY', 'evento_' || to_char(base, 'YYYY_MM'));
    EXECUTE format('ALTER TABLE auditoria.%I FORCE ROW LEVEL SECURITY', 'evento_' || to_char(base, 'YYYY_MM'));
  END LOOP;
END
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION auditoria.crear_particiones(int) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION auditoria.crear_particiones(int) TO medic_app;--> statement-breakpoint
SELECT auditoria.crear_particiones(3);--> statement-breakpoint

ALTER TABLE auditoria.evento ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE auditoria.evento FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY aislamiento ON auditoria.evento
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

-- La app solo agrega y lee; únicamente el sellado puede actualizar, y solo sus 4 columnas.
REVOKE ALL ON auditoria.evento FROM medic_app;--> statement-breakpoint
GRANT INSERT, SELECT ON auditoria.evento TO medic_app;--> statement-breakpoint
GRANT UPDATE (secuencia, hash_previo, hash, sellado_en) ON auditoria.evento TO medic_app;--> statement-breakpoint

-- Una fila sellada es inmutable (también para el dueño, salvo que deshabilite el trigger a propósito).
CREATE FUNCTION auditoria.rechazar_update_sellado() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.hash IS NOT NULL THEN
    RAISE EXCEPTION 'auditoria.evento: un evento sellado no se modifica' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END
$$;--> statement-breakpoint
CREATE TRIGGER evento_sellado_inmutable BEFORE UPDATE ON auditoria.evento
  FOR EACH ROW EXECUTE FUNCTION auditoria.rechazar_update_sellado();--> statement-breakpoint

-- El worker de sellado debe listar los tenants sin contexto: solo con este valor local a la transacción
-- (set_config(..., true)) y solo lectura. Mismo patrón que resolver_slug (ADR-011).
CREATE POLICY listar_para_worker ON organizacion.tenant FOR SELECT
  USING (current_setting('app.listar_tenants', true) = 'on');
