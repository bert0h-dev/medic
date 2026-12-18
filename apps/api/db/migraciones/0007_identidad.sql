CREATE TABLE "identidad"."permiso" (
	"codigo" text PRIMARY KEY NOT NULL,
	"modulo" text NOT NULL,
	"descripcion" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "identidad"."rol" (
	"id" uuid PRIMARY KEY NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" uuid,
	"actualizado_en" timestamp with time zone,
	"actualizado_por" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"eliminado_en" timestamp with time zone,
	"tenant_id" uuid,
	"codigo" text NOT NULL,
	"nombre" text NOT NULL,
	"descuento_max_pct" numeric(5, 2) DEFAULT '0' NOT NULL,
	CONSTRAINT "rol_tenant_id_codigo_unique" UNIQUE NULLS NOT DISTINCT("tenant_id","codigo"),
	CONSTRAINT "rol_descuento_max_pct_check" CHECK ("identidad"."rol"."descuento_max_pct" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "identidad"."rol_permiso" (
	"tenant_id" uuid,
	"rol_id" uuid NOT NULL,
	"permiso_codigo" text NOT NULL,
	CONSTRAINT "rol_permiso_rol_id_permiso_codigo_pk" PRIMARY KEY("rol_id","permiso_codigo")
);
--> statement-breakpoint
CREATE TABLE "identidad"."sesion" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"ultima_actividad_en" timestamp with time zone DEFAULT now() NOT NULL,
	"expira_en" timestamp with time zone NOT NULL,
	"ip" "inet",
	"user_agent" text,
	"revocada_en" timestamp with time zone,
	"sede_activa_id" uuid,
	CONSTRAINT "sesion_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "identidad"."usuario" (
	"id" uuid PRIMARY KEY NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" uuid,
	"actualizado_en" timestamp with time zone,
	"actualizado_por" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"eliminado_en" timestamp with time zone,
	"tenant_id" uuid NOT NULL,
	"email" "citext" NOT NULL,
	"nombre" text NOT NULL,
	"apellidos" text NOT NULL,
	"telefono" text,
	"password_hash" text,
	"totp_secreto_cifrado" "bytea",
	"totp_activo" boolean DEFAULT false NOT NULL,
	"codigos_recuperacion_hash" text[],
	"idioma" text DEFAULT 'es' NOT NULL,
	"estado" text DEFAULT 'activo' NOT NULL,
	"intentos_fallidos" integer DEFAULT 0 NOT NULL,
	"bloqueado_hasta" timestamp with time zone,
	"ultimo_acceso_en" timestamp with time zone,
	"pin_firma_hash" text,
	CONSTRAINT "usuario_tenant_id_email_unique" UNIQUE("tenant_id","email"),
	CONSTRAINT "usuario_idioma_check" CHECK ("identidad"."usuario"."idioma" in ('es','en')),
	CONSTRAINT "usuario_estado_check" CHECK ("identidad"."usuario"."estado" in ('activo','bloqueado','baja'))
);
--> statement-breakpoint
CREATE TABLE "identidad"."usuario_rol" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"rol_id" uuid NOT NULL,
	"sede_id" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" uuid,
	CONSTRAINT "usuario_rol_usuario_id_rol_id_sede_id_unique" UNIQUE NULLS NOT DISTINCT("usuario_id","rol_id","sede_id")
);
--> statement-breakpoint
ALTER TABLE "identidad"."rol" ADD CONSTRAINT "rol_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "organizacion"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identidad"."rol_permiso" ADD CONSTRAINT "rol_permiso_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "organizacion"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identidad"."rol_permiso" ADD CONSTRAINT "rol_permiso_rol_id_rol_id_fk" FOREIGN KEY ("rol_id") REFERENCES "identidad"."rol"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identidad"."rol_permiso" ADD CONSTRAINT "rol_permiso_permiso_codigo_permiso_codigo_fk" FOREIGN KEY ("permiso_codigo") REFERENCES "identidad"."permiso"("codigo") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identidad"."sesion" ADD CONSTRAINT "sesion_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "organizacion"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identidad"."sesion" ADD CONSTRAINT "sesion_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "identidad"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identidad"."sesion" ADD CONSTRAINT "sesion_sede_activa_id_sede_id_fk" FOREIGN KEY ("sede_activa_id") REFERENCES "organizacion"."sede"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identidad"."usuario" ADD CONSTRAINT "usuario_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "organizacion"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identidad"."usuario_rol" ADD CONSTRAINT "usuario_rol_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "organizacion"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identidad"."usuario_rol" ADD CONSTRAINT "usuario_rol_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "identidad"."usuario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identidad"."usuario_rol" ADD CONSTRAINT "usuario_rol_rol_id_rol_id_fk" FOREIGN KEY ("rol_id") REFERENCES "identidad"."rol"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identidad"."usuario_rol" ADD CONSTRAINT "usuario_rol_sede_id_sede_id_fk" FOREIGN KEY ("sede_id") REFERENCES "organizacion"."sede"("id") ON DELETE no action ON UPDATE no action;