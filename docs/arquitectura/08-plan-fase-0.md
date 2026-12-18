# 08 · Plan de la Fase 0 · Cimientos (semanas 1–3)

> Objetivo: al terminar la semana 3 existe un esqueleto **desplegado en el ambiente de pruebas** con autenticación, permisos, multi-tenant, bitácora, outbox, catálogos y CI/CD. A partir de ahí, cada semana de la Fase 1 agrega funcionalidad visible sobre cimientos que ya no se tocan.

## Semana 1 · Repositorio, base de datos y plataforma

| # | Tarea | Terminado cuando… |
|---|-------|-------------------|
| 1.1 ✅ | Inicializar el monorepo (pnpm, Turborepo, TS estricto, ESLint + boundaries, Prettier, commitlint, Lefthook) | `pnpm lint && pnpm typecheck` pasan en vacío |
| 1.2 ✅ | `infra/docker/compose.yml` con MinIO, Gotenberg y Mailpit; proyecto en **Neon** (ramas `dev` y `pruebas`, PostgreSQL 18, región `aws-us-east-2`) y base en **Upstash**; `.env` desde `.env.example` (ADR-010) | `pnpm dev:infra` levanta los servicios locales y la API alcanza Neon y Upstash |
| 1.3 ✅ | `apps/api` con NestJS + Fastify, `main.api.ts` y `main.worker.ts`, configuración validada con Zod (variables de entorno) | La API responde `/salud/vivo` y `/salud/listo` |
| 1.4 ✅ | Drizzle + rol `medic_app` (creado por SQL; el dueño es el rol del proyecto Neon), extensiones, esquemas por módulo, migración base por el endpoint **directo** de Neon | `pnpm db:migrate` crea los esquemas en la rama `dev` |
| 1.5 ✅ | **Contexto de petición + transacción con `app.tenant_id`** (`nestjs-cls`) y helper `conTransaccion()`, compatible con el pooler de Neon (sin estado de sesión) | Prueba de integración: sin tenant → 0 filas; tenant A no ve a B; también contra el endpoint con pooler de Neon |
| 1.6 ✅ | Prueba de CI que falla si una tabla con `tenant_id` no tiene RLS forzado | Prueba en verde |
| 1.7 ✅ | Plataforma: UUIDv7, folios, errores problem+json, logger con redacción, i18n del backend | Pruebas unitarias |
| 1.8 ✅ | GitHub Actions: lint → typecheck → unitarias → integración (PostgreSQL 18 como servicio) | PR en verde |

## Semana 2 · Identidad, permisos y auditoría

> **Orden ajustado (2026-12-17):** 2.4 → 2.5 → 3.4 → 2.6 → 2.7 → resto de la semana 3, para tener el login con el menú funcionando en el navegador antes. La 3.4 adelanta solo la parte de `packages/i18n` que necesitan sus pantallas; el resto de la 3.3 sigue en su lugar.

| # | Tarea | Terminado cuando… |
|---|-------|-------------------|
| 2.1 | Esquema `organizacion` (tenant, sede, área, recurso, configuración) + semilla de CMP (RS, ZR, `America/Tijuana`) | Semilla aplicada ✅ |
| 2.2 | Esquema `identidad` + semilla de permisos y roles de sistema | Catálogo de permisos de [03](03-seguridad-y-acceso.md) §4.2 sembrado ✅ |
| 2.3 | Login con Argon2id, sesión opaca en cookie, expiración por inactividad, bloqueo por intentos, *rate limiting* | E2E de login/logout ✅ |
| 2.4 | TOTP: configurar, verificar, códigos de recuperación; obligatorio para el personal | Un usuario sin 2FA no pasa del primer login ✅ |
| 2.5 | Guard `@RequierePermiso`, sede activa, caché de permisos | Pruebas por endpoint ✅ |
| 2.6 | Esquema `auditoria` particionado + `AuditoriaService` + interceptor `@AuditarLectura` + job de sellado y verificador | Cadena verificada en una prueba ✅ (el job usa un intervalo simple de 60 s hasta que haya colas reales con BullMQ) |
| 2.7 | Outbox: publicar en la transacción, worker con `SKIP LOCKED`, `outbox_consumo`, reintentos con espera exponencial | Prueba: evento procesado una sola vez por handler aunque se reintente | ✅ (el despachador usa un intervalo simple de 1 s; BullMQ llegará cuando haya colas reales)

## Semana 3 · Catálogos, frontend base y despliegue

| # | Tarea | Terminado cuando… |
|---|-------|-------------------|
| 3.1 ✅ | Esquema `catalogos`: especialidades, servicios, listas de precios, precios con vigencia, tasas de impuesto por sede; `resolverPrecio()` y `tasaImpuesto()` en `dominio/` | Pruebas unitarias de resolución (médico+sede > médico > sede > general; vigencias) ✅ |
| 3.2 | Semillas globales: CIE-10, catálogos SAT, códigos postales | Búsqueda `GET /cie10?q=diab` en < 100 ms |
| 3.3 ✅ | `packages/shared` (dinero con decimal.js, fechas con zona, enums, códigos de error) y `packages/i18n` | Pruebas de redondeo y conversión ✅ |
| 3.4 | `apps/web`: Vite + TanStack Router/Query + shadcn/ui + i18next; login, 2FA, selector de sede, layout con menú por permisos | Login funcional contra la API ✅ |
| 3.5 | Pantallas de administración mínimas: usuarios/roles, sedes/consultorios, servicios/precios | CRUD funcional ✅ |
| 3.6 | Plataforma de archivos (S3 + URL firmadas) y PDF (Gotenberg) con una plantilla de prueba es/en | PDF de prueba descargable |
| 3.7 | Dockerfile multi-stage (una imagen para api/worker; web estático), Terraform del ambiente de **pruebas** en el proveedor elegido* | Despliegue automático al hacer merge a `main` |
| 3.8 | Sentry, health checks, monitor externo | Error de prueba visible en Sentry |

\* Si la nube aún no se elige al llegar a la tarea 3.7, se despliega `pruebas` en el candidato más probable (la infraestructura es desechable) o en una VM con Docker Compose en una región de México; la decisión final de producción puede esperar hasta la semana 18.

## Trámites que deben iniciarse en la semana 1 (tardan)

| Trámite | Por qué ahora |
|---------|---------------|
| **WhatsApp Business Platform**: verificación del negocio en Meta Business, número para la Cloud API y plantillas es/en (confirmación, recordatorio, cancelación, receta lista) | La verificación y la aprobación de plantillas pueden tardar días o semanas; resolver P-07 (migrar el número actual o usar uno nuevo) |
| **Facturama**: cuenta, sandbox y CSD del centro | Necesario para la semana 16 |
| **PSC / TSA** para sellos de tiempo: cotizar y definir por documento o por lote (P-03) | Necesario para la semana 12 |
| **Jurídico**: validar el esquema de firma (CA interna + sello) | Bloquea el diseño final de la firma (semana 12) |
| **Contador**: tasas de IVA (8 % fronterizo), exenciones, régimen (P-02) | Necesario para la semana 16 |
| **Exportaciones del sistema actual**: muestra de pacientes, citas y notas (P-10 para laboratorio, después) | Permite diseñar los importadores con datos reales |
| **Elegir sede piloto** (P-08) | Planear la capacitación |

## Riesgos de la Fase 0

| Riesgo | Mitigación |
|--------|------------|
| Perfeccionar los cimientos más de la cuenta | Límite estricto de 3 semanas; lo que no esté terminado y no sea de seguridad pasa al backlog |
| RLS y transacciones complican el ORM | Se resuelve en la tarea 1.5 con una prueba concreta antes de escribir módulos; si Drizzle estorba, se ajusta (ADR-003) antes de la semana 2 |
| La nube sigue sin decidirse | Ver la nota de la tarea 3.7 |

## Después de la Fase 0

Semanas 4–7: `pacientes` y `medicos` → semanas 8–11: `agenda` → semanas 12–15: `expediente` + `firma` → semanas 16–18: `caja` + `facturacion` → semana 19: `notificaciones` → semana 20: migración, reportes, piloto (ver [analisis/15](../../analisis/15-alcance-fases-y-roadmap.md)).
