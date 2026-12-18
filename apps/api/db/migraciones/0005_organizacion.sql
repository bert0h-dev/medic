CREATE TABLE "organizacion"."area" (
	"id" uuid PRIMARY KEY NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" uuid,
	"actualizado_en" timestamp with time zone,
	"actualizado_por" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"eliminado_en" timestamp with time zone,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"tipo" text NOT NULL,
	"centro_costos" text,
	CONSTRAINT "area_tenant_id_sede_id_nombre_unique" UNIQUE("tenant_id","sede_id","nombre"),
	CONSTRAINT "area_id_sede_id_unique" UNIQUE("id","sede_id"),
	CONSTRAINT "area_tipo_check" CHECK ("organizacion"."area"."tipo" in ('consulta','laboratorio','imagen','farmacia','administracion'))
);
--> statement-breakpoint
CREATE TABLE "organizacion"."configuracion_sede" (
	"id" uuid PRIMARY KEY NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" uuid,
	"actualizado_en" timestamp with time zone,
	"actualizado_por" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"eliminado_en" timestamp with time zone,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"clave" text NOT NULL,
	"valor" jsonb NOT NULL,
	CONSTRAINT "configuracion_sede_tenant_id_sede_id_clave_unique" UNIQUE("tenant_id","sede_id","clave")
);
--> statement-breakpoint
CREATE TABLE "organizacion"."recurso" (
	"id" uuid PRIMARY KEY NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" uuid,
	"actualizado_en" timestamp with time zone,
	"actualizado_por" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"eliminado_en" timestamp with time zone,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"area_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"nombre" text NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "recurso_tenant_id_sede_id_nombre_unique" UNIQUE("tenant_id","sede_id","nombre"),
	CONSTRAINT "recurso_tipo_check" CHECK ("organizacion"."recurso"."tipo" in ('consultorio','equipo','sala'))
);
--> statement-breakpoint
CREATE TABLE "organizacion"."sede" (
	"id" uuid PRIMARY KEY NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" uuid,
	"actualizado_en" timestamp with time zone,
	"actualizado_por" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"eliminado_en" timestamp with time zone,
	"tenant_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"codigo" text NOT NULL,
	"zona_horaria" text NOT NULL,
	"moneda_base" text NOT NULL,
	"direccion" jsonb,
	"clues" text,
	"telefono" text,
	"activa" boolean DEFAULT true NOT NULL,
	CONSTRAINT "sede_tenant_id_codigo_unique" UNIQUE("tenant_id","codigo"),
	CONSTRAINT "sede_moneda_base_check" CHECK ("organizacion"."sede"."moneda_base" in ('MXN','USD'))
);
--> statement-breakpoint
CREATE TABLE "organizacion"."tenant" (
	"id" uuid PRIMARY KEY NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" uuid,
	"actualizado_en" timestamp with time zone,
	"actualizado_por" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"eliminado_en" timestamp with time zone,
	"nombre" text NOT NULL,
	"slug" text NOT NULL,
	"estado" text DEFAULT 'activo' NOT NULL,
	"configuracion" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "tenant_slug_unique" UNIQUE("slug"),
	CONSTRAINT "tenant_estado_check" CHECK ("organizacion"."tenant"."estado" in ('activo','suspendido'))
);
--> statement-breakpoint
ALTER TABLE "organizacion"."area" ADD CONSTRAINT "area_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "organizacion"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizacion"."area" ADD CONSTRAINT "area_sede_id_sede_id_fk" FOREIGN KEY ("sede_id") REFERENCES "organizacion"."sede"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizacion"."configuracion_sede" ADD CONSTRAINT "configuracion_sede_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "organizacion"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizacion"."configuracion_sede" ADD CONSTRAINT "configuracion_sede_sede_id_sede_id_fk" FOREIGN KEY ("sede_id") REFERENCES "organizacion"."sede"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizacion"."recurso" ADD CONSTRAINT "recurso_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "organizacion"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizacion"."recurso" ADD CONSTRAINT "recurso_sede_id_sede_id_fk" FOREIGN KEY ("sede_id") REFERENCES "organizacion"."sede"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizacion"."recurso" ADD CONSTRAINT "recurso_area_id_sede_id_area_id_sede_id_fk" FOREIGN KEY ("area_id","sede_id") REFERENCES "organizacion"."area"("id","sede_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizacion"."sede" ADD CONSTRAINT "sede_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "organizacion"."tenant"("id") ON DELETE no action ON UPDATE no action;