CREATE TABLE "plataforma"."outbox" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"sede_id" uuid,
	"actor_id" uuid,
	"datos" jsonb NOT NULL,
	"ocurrido_en" timestamp with time zone DEFAULT now() NOT NULL,
	"disponible_en" timestamp with time zone DEFAULT now() NOT NULL,
	"intentos" integer DEFAULT 0 NOT NULL,
	"ultimo_error" text,
	"procesado_en" timestamp with time zone,
	"fallido_en" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "plataforma"."outbox_consumo" (
	"evento_id" uuid NOT NULL,
	"handler" text NOT NULL,
	"tenant_id" uuid NOT NULL,
	"procesado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "outbox_consumo_evento_id_handler_pk" PRIMARY KEY("evento_id","handler")
);
--> statement-breakpoint
CREATE INDEX "outbox_pendientes_idx" ON "plataforma"."outbox" USING btree ("tenant_id","disponible_en") WHERE "plataforma"."outbox"."procesado_en" is null and "plataforma"."outbox"."fallido_en" is null;--> statement-breakpoint
-- RLS forzado y permisos mínimos (SQL manual, ADR-002/003): la app publica, actualiza el estado y no borra.
ALTER TABLE plataforma.outbox ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE plataforma.outbox FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY aislamiento ON plataforma.outbox
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE plataforma.outbox_consumo ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE plataforma.outbox_consumo FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY aislamiento ON plataforma.outbox_consumo
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
REVOKE ALL ON plataforma.outbox, plataforma.outbox_consumo FROM medic_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON plataforma.outbox TO medic_app;--> statement-breakpoint
GRANT SELECT, INSERT ON plataforma.outbox_consumo TO medic_app;
