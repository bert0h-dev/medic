CREATE TABLE "catalogos"."especialidad" (
	"id" uuid PRIMARY KEY NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" uuid,
	"actualizado_en" timestamp with time zone,
	"actualizado_por" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"eliminado_en" timestamp with time zone,
	"tenant_id" uuid NOT NULL,
	"codigo" text NOT NULL,
	"nombre_es" text NOT NULL,
	"nombre_en" text,
	"confidencial_por_defecto" boolean DEFAULT false NOT NULL,
	CONSTRAINT "especialidad_tenant_id_codigo_unique" UNIQUE("tenant_id","codigo")
);
--> statement-breakpoint
CREATE TABLE "catalogos"."lista_precio" (
	"id" uuid PRIMARY KEY NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" uuid,
	"actualizado_en" timestamp with time zone,
	"actualizado_por" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"eliminado_en" timestamp with time zone,
	"tenant_id" uuid NOT NULL,
	"codigo" text NOT NULL,
	"nombre" text NOT NULL,
	"moneda" text NOT NULL,
	"es_default" boolean DEFAULT false NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	CONSTRAINT "lista_precio_tenant_id_codigo_unique" UNIQUE("tenant_id","codigo"),
	CONSTRAINT "lista_precio_moneda_check" CHECK ("catalogos"."lista_precio"."moneda" in ('MXN','USD'))
);
--> statement-breakpoint
CREATE TABLE "catalogos"."precio" (
	"id" uuid PRIMARY KEY NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" uuid,
	"actualizado_en" timestamp with time zone,
	"actualizado_por" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"eliminado_en" timestamp with time zone,
	"tenant_id" uuid NOT NULL,
	"lista_precio_id" uuid NOT NULL,
	"servicio_id" uuid NOT NULL,
	"medico_id" uuid,
	"sede_id" uuid,
	"monto" numeric(12, 2) NOT NULL,
	"vigente_desde" date NOT NULL,
	"vigente_hasta" date,
	CONSTRAINT "precio_monto_check" CHECK ("catalogos"."precio"."monto" >= 0),
	CONSTRAINT "precio_vigencia_check" CHECK ("catalogos"."precio"."vigente_hasta" is null or "catalogos"."precio"."vigente_hasta" >= "catalogos"."precio"."vigente_desde")
);
--> statement-breakpoint
CREATE TABLE "catalogos"."servicio" (
	"id" uuid PRIMARY KEY NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" uuid,
	"actualizado_en" timestamp with time zone,
	"actualizado_por" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"eliminado_en" timestamp with time zone,
	"tenant_id" uuid NOT NULL,
	"codigo" text NOT NULL,
	"nombre_es" text NOT NULL,
	"nombre_en" text,
	"tipo" text NOT NULL,
	"especialidad_id" uuid,
	"area_tipo" text,
	"duracion_min" integer,
	"agendable" boolean DEFAULT false NOT NULL,
	"clave_prod_serv_sat" text,
	"clave_unidad_sat" text,
	"objeto_impuesto" text,
	"categoria_fiscal" text DEFAULT 'servicio_medico' NOT NULL,
	"emisor_por_defecto" text DEFAULT 'centro' NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "servicio_tenant_id_codigo_unique" UNIQUE("tenant_id","codigo"),
	CONSTRAINT "servicio_tipo_check" CHECK ("catalogos"."servicio"."tipo" in ('consulta','procedimiento','estudio_lab','estudio_imagen','paquete','cargo_no_show','otro')),
	CONSTRAINT "servicio_categoria_fiscal_check" CHECK ("catalogos"."servicio"."categoria_fiscal" in ('servicio_medico','insumo','medicamento','otro')),
	CONSTRAINT "servicio_emisor_check" CHECK ("catalogos"."servicio"."emisor_por_defecto" in ('centro','medico')),
	CONSTRAINT "servicio_area_tipo_check" CHECK ("catalogos"."servicio"."area_tipo" is null or "catalogos"."servicio"."area_tipo" in ('consulta','laboratorio','imagen','farmacia','administracion')),
	CONSTRAINT "servicio_duracion_check" CHECK ("catalogos"."servicio"."duracion_min" is null or "catalogos"."servicio"."duracion_min" > 0)
);
--> statement-breakpoint
CREATE TABLE "catalogos"."tasa_impuesto" (
	"id" uuid PRIMARY KEY NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" uuid,
	"actualizado_en" timestamp with time zone,
	"actualizado_por" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"eliminado_en" timestamp with time zone,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid,
	"categoria_fiscal" text NOT NULL,
	"impuesto" text DEFAULT 'IVA' NOT NULL,
	"tipo_factor" text NOT NULL,
	"tasa" numeric(7, 6),
	"vigente_desde" date NOT NULL,
	"vigente_hasta" date,
	CONSTRAINT "tasa_categoria_fiscal_check" CHECK ("catalogos"."tasa_impuesto"."categoria_fiscal" in ('servicio_medico','insumo','medicamento','otro')),
	CONSTRAINT "tasa_impuesto_check" CHECK ("catalogos"."tasa_impuesto"."impuesto" in ('IVA')),
	CONSTRAINT "tasa_tipo_factor_check" CHECK ("catalogos"."tasa_impuesto"."tipo_factor" in ('Tasa','Exento')),
	CONSTRAINT "tasa_exento_check" CHECK (("catalogos"."tasa_impuesto"."tipo_factor" = 'Exento' and "catalogos"."tasa_impuesto"."tasa" is null) or ("catalogos"."tasa_impuesto"."tipo_factor" = 'Tasa' and "catalogos"."tasa_impuesto"."tasa" is not null and "catalogos"."tasa_impuesto"."tasa" between 0 and 1)),
	CONSTRAINT "tasa_vigencia_check" CHECK ("catalogos"."tasa_impuesto"."vigente_hasta" is null or "catalogos"."tasa_impuesto"."vigente_hasta" >= "catalogos"."tasa_impuesto"."vigente_desde")
);
--> statement-breakpoint
ALTER TABLE "catalogos"."especialidad" ADD CONSTRAINT "especialidad_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "organizacion"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogos"."lista_precio" ADD CONSTRAINT "lista_precio_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "organizacion"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogos"."precio" ADD CONSTRAINT "precio_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "organizacion"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogos"."precio" ADD CONSTRAINT "precio_lista_precio_id_lista_precio_id_fk" FOREIGN KEY ("lista_precio_id") REFERENCES "catalogos"."lista_precio"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogos"."precio" ADD CONSTRAINT "precio_servicio_id_servicio_id_fk" FOREIGN KEY ("servicio_id") REFERENCES "catalogos"."servicio"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogos"."precio" ADD CONSTRAINT "precio_sede_id_sede_id_fk" FOREIGN KEY ("sede_id") REFERENCES "organizacion"."sede"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogos"."servicio" ADD CONSTRAINT "servicio_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "organizacion"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogos"."servicio" ADD CONSTRAINT "servicio_especialidad_id_especialidad_id_fk" FOREIGN KEY ("especialidad_id") REFERENCES "catalogos"."especialidad"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogos"."tasa_impuesto" ADD CONSTRAINT "tasa_impuesto_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "organizacion"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogos"."tasa_impuesto" ADD CONSTRAINT "tasa_impuesto_sede_id_sede_id_fk" FOREIGN KEY ("sede_id") REFERENCES "organizacion"."sede"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
-- SQL manual (ADR-002/003): EXCLUDE de no traslape, RLS forzado y sin DELETE para la app.
ALTER TABLE catalogos.precio ADD CONSTRAINT precio_sin_traslape EXCLUDE USING gist (
  tenant_id WITH =, lista_precio_id WITH =, servicio_id WITH =,
  (coalesce(medico_id, '00000000-0000-0000-0000-000000000000'::uuid)) WITH =, (coalesce(sede_id, '00000000-0000-0000-0000-000000000000'::uuid)) WITH =,
  daterange(vigente_desde, vigente_hasta, '[]') WITH &&);--> statement-breakpoint
ALTER TABLE catalogos.tasa_impuesto ADD CONSTRAINT tasa_impuesto_sin_traslape EXCLUDE USING gist (
  tenant_id WITH =, (coalesce(sede_id, '00000000-0000-0000-0000-000000000000'::uuid)) WITH =, categoria_fiscal WITH =, impuesto WITH =,
  daterange(vigente_desde, vigente_hasta, '[]') WITH &&);--> statement-breakpoint
ALTER TABLE catalogos.especialidad ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE catalogos.especialidad FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY aislamiento ON catalogos.especialidad
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE catalogos.servicio ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE catalogos.servicio FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY aislamiento ON catalogos.servicio
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE catalogos.lista_precio ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE catalogos.lista_precio FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY aislamiento ON catalogos.lista_precio
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE catalogos.precio ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE catalogos.precio FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY aislamiento ON catalogos.precio
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE catalogos.tasa_impuesto ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE catalogos.tasa_impuesto FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY aislamiento ON catalogos.tasa_impuesto
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
REVOKE DELETE ON catalogos.especialidad, catalogos.servicio, catalogos.lista_precio, catalogos.precio, catalogos.tasa_impuesto FROM medic_app;
