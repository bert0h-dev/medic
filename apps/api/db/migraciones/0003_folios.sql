CREATE TABLE "plataforma"."folio_secuencia" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid,
	"tipo" text NOT NULL,
	"anio" integer,
	"ultimo" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "folio_secuencia_tenant_id_sede_id_tipo_anio_unique" UNIQUE NULLS NOT DISTINCT("tenant_id","sede_id","tipo","anio")
);
