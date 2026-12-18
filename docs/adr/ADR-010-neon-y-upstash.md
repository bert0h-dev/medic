# ADR-010 · Neon (PostgreSQL) y Upstash (Redis) para desarrollo y pruebas

- **Estado**: Aceptado para `local` y `pruebas` · **Pendiente para `produccion`** (ver §4)
- **Fecha**: 2026-12-14
- **Relacionado con**: ADR-002, ADR-004 (residencia de datos; este ADR lo complementa, no lo reemplaza), arquitectura/06, plan de la Fase 0

## Contexto

- Decisión del responsable del proyecto: usar **Neon** como PostgreSQL administrado y, por ahora, **Upstash** como Redis para pruebas.
- Ventajas para un solo desarrollador: nada que operar, sin Docker para la BD y Redis en el día a día, **ramas de base de datos** de Neon (una por ambiente o por PR), escala a cero y costo bajo o nulo en esta etapa.
- Restricción del cliente (ADR-004, RNF-25): los datos clínicos y personales **reales** deben residir en México o con un proveedor con control claro y cumplimiento de la LFPDPPP.
- Al 2026-12-14, **ni Neon ni Upstash tienen región en México**. Neon ofrece Postgres en 8 regiones de AWS (EE. UU.: N. Virginia, Ohio, Oregon; Europa, Asia y São Paulo). Upstash opera en regiones de AWS y GCP sin presencia en México.

## Decisión

### 1. Ambientes `local` y `pruebas` (datos sintéticos únicamente)

| Pieza | Servicio | Detalle |
|-------|----------|---------|
| PostgreSQL | **Neon**, región `aws-us-west-2` (Oregon, la más cercana a Baja California) | Un proyecto `medic` con ramas: `pruebas` (rama principal del ambiente de pruebas) y `dev` (desarrollo del día a día). Ramas temporales por PR si hacen falta |
| Redis | **Upstash Redis**, región `us-west-1` o `us-west-2` (la que quede junto a la API) | Conexión TCP con TLS (`rediss://`), una base por ambiente o, si el plan solo permite una, prefijo de claves por ambiente (`medic:dev:`, `medic:pruebas:`) |
| Pruebas de integración en CI | **Contenedor de servicio de GitHub Actions** (`postgres:18`) | Rápidas, aisladas y desechables; misma versión mayor que Neon. Se prefirió a Testcontainers (2026-12-17): mismo resultado sin dependencia ni código de arranque |

### 2. Ajustes técnicos que impone Neon

| Tema | Regla |
|------|-------|
| Conexiones | La aplicación usa el endpoint **con pooler** (`…-pooler…`, PgBouncer en modo transacción). Las migraciones usan el endpoint **directo** (sin pooler) |
| Contexto de tenant | Solo `set_config('app.tenant_id', $1, true)` **dentro de la transacción** (ya era el diseño). Prohibido `SET` a nivel de sesión, `LISTEN/NOTIFY` y sentencias preparadas con nombre, porque no sobreviven al pooler en modo transacción |
| Roles | Las migraciones corren con el rol dueño del proyecto Neon (equivale a `medic_owner`). `medic_app` se crea por SQL en una migración, sin `BYPASSRLS` y sin ser dueño de las tablas |
| Extensiones | `pg_trgm`, `unaccent`, `btree_gist`, `pgcrypto` y `citext` están disponibles en Neon; la migración base las crea |
| Versión | La misma versión mayor de PostgreSQL en Neon, en el PostgreSQL del CI y en producción |
| Arranque en frío | Con escala a cero, la primera consulta tras un periodo inactivo tarda más. Aceptable en `dev`/`pruebas`; en `produccion` se desactivaría la escala a cero |
| Respaldos | El historial de Neon (restauración a un punto en el tiempo) cubre `dev`/`pruebas`; la ventana depende del plan |

### 3. Ajustes técnicos que impone Upstash

| Tema | Regla |
|------|-------|
| Cliente | `ioredis` con `rediss://` y `maxRetriesPerRequest: null` (requisito de BullMQ) |
| Costo por comandos | BullMQ hace sondeo constante; en planes que cobran por comando, un worker inactivo consume comandos. Se configura `drainDelay` alto y un intervalo de detección de trabajos estancados más largo, y se vigila el consumo en el panel de Upstash. Si el costo crece, se pasa a un plan de precio fijo o a Redis en contenedor |
| Datos | Redis no guarda datos clínicos: solo colas con IDs, caché de catálogos y permisos, y *rate limiting* |

### 4. Producción: decisión pendiente

Usar Neon o Upstash con **datos reales** en una región fuera de México **contradice el requisito del cliente**. Antes de producción debe elegirse una de estas opciones:

| Opción | Implica |
|--------|---------|
| A. Producción en región de México (ADR-004) | PostgreSQL y Redis administrados en Querétaro (AWS, Azure o GCP). El código no cambia: es PostgreSQL y Redis estándar |
| B. Neon/Upstash en EE. UU. con autorización del cliente | Aceptación **por escrito** de la dirección y del jurídico de CMP, transferencia declarada en el aviso de privacidad, contratos de encargado con Neon y Upstash, y revisión de latencia entre la API y la BD |
| C. Neon en México si lo ofrece en el futuro | Revisar la lista de regiones de Neon antes de decidir |

Mientras no se decida, **está prohibido cargar datos reales** (incluida la migración de pacientes) en Neon o Upstash.

## Notas de implementación (2026-12-15)

- El proyecto de Neon se creó en **`aws-us-east-2` (Ohio)** con **PostgreSQL 18** (la versión por defecto de Neon). Se acepta para `dev`/`pruebas` (solo datos sintéticos); la región de un proyecto Neon no se puede cambiar, y Oregon solo daría algo menos de latencia desde Baja California. **PostgreSQL 18** pasa a ser la versión mayor del proyecto (CI y producción incluidos).
- Upstash solo acepta conexiones TLS: `REDIS_URL` debe empezar con `rediss://`. `pnpm infra:verificar` lo detecta.
- `sslmode=verify-full` en las URLs de Neon (el driver `pg` ya trata `require` como `verify-full` y avisa del cambio futuro).

## Alternativas consideradas

| Opción | Pros | Contras |
|--------|------|---------|
| **Neon + Upstash en dev/pruebas** ✅ | Cero operación, ramas de BD, costo bajo, ideal para una persona | Fuera de México; dependencia de internet para desarrollar |
| PostgreSQL y Redis en Docker local | Sin internet, sin costo | Hay que mantenerlos; sin ramas; el ambiente de pruebas igual necesitaría una BD en la nube |
| BD administrada en México desde el inicio | Cumple desde el día 1 | Más costo y configuración antes de tener producto |

## Consecuencias

- ✅ La tarea 1.2 se simplifica: el `docker-compose` local solo levanta MinIO, Gotenberg y Mailpit.
- ✅ Las ramas de Neon permiten probar migraciones en una copia antes de aplicarlas al ambiente de pruebas.
- ⚠️ Desarrollar requiere internet. Las pruebas de integración corren contra Neon en local y contra un PostgreSQL desechable en CI.
- ⚠️ La decisión de producción (§4) queda como pregunta para el cliente: P-11.
