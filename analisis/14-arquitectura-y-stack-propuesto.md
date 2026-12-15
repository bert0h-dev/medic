# 14 · Arquitectura y stack (v0.2 · decidido)

> Decisiones tomadas: **NestJS + React + PostgreSQL**, monolito modular, **1 desarrollador**, nube **aún sin elegir** → diseño portable con datos **solo en regiones de México**. Ver [18](18-validacion-y-ajustes-v0.2.md).
> Esta es la base para el documento de arquitectura detallada (`docs/`), que es el siguiente entregable.

## 1. Estilo: monolito modular

Un solo despliegue de backend, dividido en **módulos de dominio con fronteras estrictas**:

`identidad` (auth, usuarios, roles) · `organizacion` (tenant, sedes, áreas, recursos) · `catalogos` · `pacientes` · `medicos` · `agenda` · `expediente` · `firma` · `caja` · `facturacion` · `notificaciones` · `reportes` · `auditoria` · (después) `farmacia` · `inventario` · `laboratorio` · `imagen` · `portal` · `telemedicina`

Reglas:
- Un módulo **no accede a las tablas de otro**: usa su servicio público o reacciona a sus **eventos de dominio** (`CitaNoAsistida`, `ConsultaFirmada`, `RecetaEmitida`, `PagoRegistrado`).
- Los eventos se publican con un **outbox transaccional** (tabla en PostgreSQL + worker), de modo que un efecto secundario (enviar WhatsApp, generar el cargo de no-show) nunca se pierde ni se ejecuta sin que la transacción principal se haya confirmado.
- Así, cualquier módulo (por ejemplo, la integración con laboratorio) puede separarse en un servicio propio en el futuro sin reescribirse.

Por qué no microservicios: un solo desarrollador, ~100 consultas/día y la necesidad de transacciones ACID entre caja, agenda e inventario.

## 2. Vista de componentes

```
   Personal (2 sedes)            Pacientes (es/en)            Webhooks externos
         │                              │                     (WhatsApp, PAC, pagos)
         ▼                              ▼                              │
 ┌───────────────┐            ┌─────────────────┐                      │
 │ apps/web      │            │ apps/portal     │  (fase 2, PWA)       │
 │ React SPA     │            │ React PWA       │                      │
 └───────┬───────┘            └────────┬────────┘                      │
         └──────────────┬──────────────┘                               │
                        ▼ HTTPS (REST + OpenAPI) / WebSocket (tableros)│
           ┌────────────────────────────────────────────┐              │
           │ Reverse proxy / TLS (Caddy o balanceador)  │◄─────────────┘
           └───────────────────┬────────────────────────┘
                               ▼
           ┌────────────────────────────────────────────┐
           │ apps/api  – NestJS (monolito modular)      │
           │  proceso "api"     → HTTP                  │
           │  proceso "worker"  → colas, outbox, cron   │  (misma imagen, otro comando)
           └──┬─────────────┬──────────────┬─────────────┘
              ▼             ▼              ▼
       ┌────────────┐ ┌──────────┐ ┌────────────────────┐   ┌───────────────────┐
       │PostgreSQL16│ │ Redis    │ │ Almacenamiento     │   │ Gotenberg (PDF)   │
       │ RLS por    │ │ colas,   │ │ de objetos con API │   │ HTML → PDF        │
       │ tenant     │ │ caché    │ │ S3 (documentos,    │   └───────────────────┘
       └────────────┘ └──────────┘ │ PDFs, DICOM*)      │
                                   └────────────────────┘
  Integraciones: Facturama (CFDI) · WhatsApp Cloud API · correo · PSC NOM-151 / TSA
                 · (fase 2+) pasarela de pago · middleware de laboratorio · Orthanc/OHIF
```

## 3. Stack definitivo

| Capa | Elección | Motivo |
|------|----------|--------|
| Lenguaje | **TypeScript** en todo el monorepo | Tipos y validaciones compartidos entre backend y frontend; un solo lenguaje para un solo desarrollador |
| Monorepo | **pnpm workspaces + Turborepo** | Simple y rápido |
| Backend | **NestJS** (adaptador Fastify) | Módulos, inyección de dependencias, guards para RBAC, OpenAPI automático |
| ORM / SQL | **Drizzle ORM** + migraciones versionadas (decidido en [ADR-003](../docs/adr/ADR-003-orm-drizzle.md)) | Drizzle trabaja cerca del SQL: facilita RLS, `SET LOCAL app.tenant_id`, particionado y consultas de reportes |
| Validación | **Zod** compartido (`packages/shared`) | El mismo esquema valida el formulario en React y el request en la API |
| Base de datos | **PostgreSQL 16+** con `pg_trgm`, `unaccent`, JSONB, RLS, particionado | Ver [13](13-modelo-de-datos-preliminar.md) |
| Colas / cron | **BullMQ** sobre Redis | Recordatorios, PDFs, timbrado, outbox, reintentos |
| Frontend | **React + Vite + TypeScript**, TanStack Router, TanStack Query, React Hook Form + Zod | SPA interna rápida; sin SSR (no lo necesita) |
| UI | **shadcn/ui + Tailwind CSS**; FullCalendar (agenda); TanStack Table | Componentes maduros; evita construir calendario y tablas |
| i18n | **i18next** (frontend) + nestjs-i18n (mensajes y plantillas) | es/en |
| Fechas / dinero | Temporal API o date-fns-tz; montos en **decimal** (`numeric` en BD, decimal.js en código) | Zonas horarias IANA; sin errores de redondeo |
| PDFs | **Gotenberg** (Chromium headless en contenedor) con plantillas HTML | Recetas, resultados, tickets y CFDI con diseño exacto y en dos idiomas |
| Autenticación | Propia en NestJS: Argon2id, sesiones en cookie httpOnly + rotación, TOTP 2FA | Control total, sin dependencia de un servicio de identidad propietario (portabilidad) |
| Firma | `node-forge` / `@peculiar/x509` para la CA interna y las firmas; sello de tiempo RFC 3161 / constancia NOM-151 con un PSC | Ver [12](12-normatividad-seguridad-y-privacidad.md) §4 |
| Pruebas | **Vitest** (unitarias), Testcontainers (integración con PostgreSQL real), **Playwright** (E2E de flujos críticos) | Reglas de cobro, firma y permisos con cobertura alta |
| Observabilidad | Logs estructurados (pino) + **Sentry** + endpoint de salud/métricas | Barato y portable |
| CI/CD | **GitHub Actions**: lint → pruebas → build de imagen → despliegue | — |

> Nota ORM: Drizzle se recomienda por su control fino sobre SQL y RLS. Si se prefiere más productividad inicial, **Prisma** también es viable, pero RLS requiere más trabajo (extensiones de cliente / `$transaction` con `set_config`). Decidir en el diseño técnico (ADR-003).

## 4. Multi-tenant y multisede

- **Esquema compartido** con `tenant_id` en cada tabla de negocio.
- **Row-Level Security** en PostgreSQL: cada request abre su transacción con `SET LOCAL app.tenant_id = …` y las políticas filtran automáticamente. Defensa en profundidad: aunque una consulta olvide el filtro, la base de datos no devuelve datos de otro tenant.
- **Sede**: `sede_id` en tablas operativas; la restricción por sede se aplica en los guards de la aplicación (un usuario puede tener varias sedes).
- El usuario de base de datos de la aplicación **no es dueño de las tablas** (no puede saltarse RLS); las migraciones usan otro rol.
- Hoy existe un solo tenant (CMP). Vender como SaaS después = alta de un nuevo tenant, no un rediseño.

## 5. Portabilidad entre nubes y residencia de datos

**Regla**: el núcleo solo depende de **contenedores Docker, PostgreSQL, Redis y una API compatible con S3**. Todo lo demás es un adaptador intercambiable.

| Necesidad | AWS (mx-central-1, Querétaro) | Azure (Mexico Central, Querétaro) | GCP (northamerica-south1, Querétaro) |
|-----------|-------------------------------|-----------------------------------|--------------------------------------|
| Contenedores | ECS Fargate / Lightsail / EC2 | Container Apps / App Service | Cloud Run / GCE |
| PostgreSQL administrado | RDS for PostgreSQL | Azure Database for PostgreSQL Flexible | Cloud SQL |
| Redis | ElastiCache | Azure Cache for Redis | Memorystore |
| Objetos (S3) | S3 | Blob Storage (vía adaptador o MinIO gateway) | GCS (API compatible con S3 / interoperabilidad) |
| Secretos / llaves | Secrets Manager + KMS | Key Vault | Secret Manager + KMS |

⚠️ **Antes de elegir**, verificar que cada servicio esté disponible en la región de México de ese proveedor (las regiones son recientes y no siempre tienen todo el catálogo) y comparar precios. Abstracciones en el código:
- `StorageService` (interfaz) → implementación S3 (sirve para AWS, MinIO y GCS); Azure Blob como segunda implementación si se elige Azure.
- `SecretsProvider` y `KeyProvider` (para las llaves de firma) → variable de entorno o archivo en desarrollo; KMS / Key Vault en producción.
- **Infraestructura como código** con Terraform/OpenTofu, un módulo por proveedor.
- Ambiente local idéntico con Docker Compose (PostgreSQL, Redis, MinIO, Gotenberg, Mailpit).

### Dimensionamiento inicial (volumen CMP)

| Componente | Tamaño sugerido |
|------------|-----------------|
| API + worker | 2 contenedores pequeños (1 vCPU / 2 GB) |
| PostgreSQL | 2 vCPU / 4–8 GB, 50–100 GB de disco, respaldos automáticos con PITR (7–35 días) + volcado diario a otro bucket |
| Redis | El nivel más pequeño administrado (o un contenedor) |
| Objetos | < 100 GB el primer año sin DICOM; +0.3–0.6 TB/año con imagen (fase 4, usar almacenamiento de baja frecuencia para estudios antiguos) |

## 6. Integraciones y patrón

Cada integración vive detrás de un **puerto (interfaz) + adaptador** y se ejecuta en el worker con reintentos e idempotencia:

| Integración | Proveedor inicial | Fase | Nota |
|-------------|-------------------|:----:|------|
| CFDI 4.0 | **Facturama** (API multi-emisor) | MVP | Ambiente sandbox para pruebas |
| WhatsApp | **WhatsApp Cloud API** (Meta) directo | MVP | Plantillas aprobadas en es/en; webhook para respuestas de botones |
| Correo | Amazon SES / Resend / SMTP | MVP | Respaldo del WhatsApp |
| Sello de tiempo | PSC autorizado (NOM-151) o TSA RFC 3161 | MVP | Ver P-03 |
| Tipo de cambio | Banxico SIE API (FIX) o captura manual | MVP | Ver P-04 |
| Pasarela de pago | Stripe / Mercado Pago / Openpay / Clip | Fase 2 | Anticipos en línea; Stripe facilita cobro en USD |
| Videoconsulta | Daily / Twilio Video / Jitsi | Fase 3 | Verificar dónde procesan los datos |
| Middleware de laboratorio | HL7 v2 / ASTM vía conector | Fase 4 | Mindray / Roche |
| PACS | **Orthanc + OHIF** (contenedores) | Fase 4 | DICOMweb; worklist |
| Contabilidad | Exportación de XML + layout de pólizas | MVP | CONTPAQi / Aspel |

## 7. Seguridad (resumen técnico)

- TLS de extremo a extremo; cookies `Secure`, `HttpOnly`, `SameSite=Strict`; protección CSRF.
- RBAC con permisos `modulo.recurso.accion` evaluados en guards de NestJS + reglas de contexto (sede, relación de atención, nivel de confidencialidad).
- Bitácora de auditoría **append-only** (tabla particionada por mes; sin permisos de UPDATE/DELETE para la aplicación; encadenamiento por hash).
- Archivos privados servidos con **URL firmadas de corta duración**.
- Llaves privadas de firma cifradas con una llave maestra de KMS/Key Vault; se desbloquean con el PIN del médico.
- Escaneo de dependencias y de imágenes en CI; secretos solo en el gestor de secretos.

## 8. Estructura del repositorio

```
medic/
├── analisis/                  ← análisis funcional (este directorio)
├── docs/                      ← información del cliente, arquitectura, ADRs, diagramas
├── apps/
│   ├── api/                   ← NestJS
│   │   └── src/modules/{identidad,organizacion,catalogos,pacientes,medicos,
│   │                    agenda,expediente,firma,caja,facturacion,
│   │                    notificaciones,reportes,auditoria}/
│   ├── web/                   ← React SPA del personal
│   └── portal/                ← React PWA del paciente (fase 2)
├── packages/
│   ├── shared/                ← esquemas Zod, tipos, enums, permisos, utilidades de dinero y fechas
│   ├── ui/                    ← componentes compartidos (shadcn)
│   └── i18n/                  ← traducciones es/en
├── infra/
│   ├── docker/                ← Dockerfiles, compose local
│   └── terraform/             ← módulos por proveedor (aws, azure, gcp)
└── tools/
    ├── seed/                  ← datos sintéticos
    └── migracion/             ← importadores (pacientes, citas, notas, lab, inventario)
```

## 9. ADRs

> ✅ Redactados en [`docs/adr/`](../docs/adr/README.md). La arquitectura detallada está en [`docs/arquitectura/`](../docs/arquitectura/00-vision-general.md).

| ADR | Tema |
|-----|------|
| ADR-001 | Monolito modular con eventos de dominio y outbox |
| ADR-002 | Multi-tenant con esquema compartido + RLS |
| ADR-003 | ORM: Drizzle vs. Prisma |
| ADR-004 | Portabilidad entre nubes y residencia de datos en México |
| ADR-005 | Modelo de firma electrónica (CA interna + sello de tiempo + e.firma opcional) |
| ADR-006 | Multimoneda y manejo de tipo de cambio |
| ADR-007 | Autenticación propia (sesiones + TOTP) |
| ADR-008 | Formularios clínicos por especialidad con esquemas JSON versionados |
| ADR-009 | Estrategia de migración de datos históricos |
