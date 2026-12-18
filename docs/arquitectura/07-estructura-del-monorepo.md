# 07 · Estructura del monorepo

## 1. Árbol

```
medic/
├── analisis/                         # análisis funcional (v0.2)
├── docs/                             # arquitectura, ADRs, runbooks
├── apps/
│   ├── api/                          # NestJS (procesos: api y worker)
│   │   ├── src/
│   │   │   ├── main.api.ts           # arranque HTTP
│   │   │   ├── main.worker.ts        # arranque de colas, outbox y cron
│   │   │   ├── app.module.ts         # raíz del proceso api
│   │   │   ├── worker.module.ts      # raíz del proceso worker
│   │   │   ├── plataforma/           # config, conexiones, salud, contexto, tx, outbox, folios, archivos, pdf, i18n, errores
│   │   │   └── modulos/
│   │   │       ├── identidad/
│   │   │       ├── organizacion/
│   │   │       ├── catalogos/
│   │   │       ├── auditoria/
│   │   │       ├── pacientes/
│   │   │       ├── medicos/
│   │   │       ├── agenda/
│   │   │       ├── expediente/
│   │   │       ├── firma/
│   │   │       ├── caja/
│   │   │       ├── facturacion/
│   │   │       ├── notificaciones/
│   │   │       └── reportes/
│   │   ├── db/
│   │   │   ├── migraciones/          # SQL generado + SQL manual (RLS, triggers, EXCLUDE); migrar.ts
│   │   │   └── semillas/             # tenant CMP (cmp.ts, `pnpm db:seed`, idempotente), catálogos, permisos, roles
│   │   ├── plantillas-pdf/           # HTML/CSS de receta, ticket, corte, CFDI (es/en)
│   │   └── test/                     # integración y utilidades
│   ├── web/                          # React SPA del personal
│   │   └── src/
│   │       ├── router.tsx            # TanStack Router (rutas por código, guards con GET /auth/yo)
│   │       ├── funcionalidades/      # agenda/, expediente/, caja/, … (componentes + hooks + consultas)
│   │       ├── componentes/          # compartidos de la app
│   │       ├── formularios-clinicos/ # renderizador de plantillas JSON Schema
│   │       └── lib/                  # cliente API, sesión, tabla módulo→permiso, tema, i18n, fechas
│   └── portal/                       # (fase 2) PWA del paciente
├── packages/
│   ├── shared/                       # Zod: DTOs, enums, códigos de error, permisos, dinero, fechas
│   ├── ui/                           # componentes shadcn/ui + Tailwind preset
│   └── i18n/                         # traducciones es / en (JSON, namespaces `web` y `errores`; recursos para i18next)
├── infra/
│   ├── docker/                       # Dockerfile (multi-stage), compose.yml
│   └── terraform/                    # modulos/{aws,azure,gcp} + ambientes/{pruebas,produccion}
├── tools/
│   ├── seed/                         # datos sintéticos realistas (faker es_MX / en_US)
│   └── migracion/                    # importadores desde el sistema actual (ADR-009)
├── .github/workflows/                # ci.yml, deploy.yml
├── package.json  pnpm-workspace.yaml  turbo.json  tsconfig.base.json
└── CLAUDE.md                         # guía para asistentes de IA del proyecto
```

Esquema Drizzle: las declaraciones de esquemas y las tablas de plataforma viven en `apps/api/src/plataforma/bd/esquema/`; cada módulo declara sus tablas en `src/modulos/<m>/infra/` y se agregan al `schema` de `drizzle.config.ts`. `apps/api/db/` solo tiene `migraciones/` y `migrar.ts`.

## 2. Estructura interna de un módulo del backend

Pragmática, en capas, sin ceremonia de más:

```
modulos/agenda/
├── index.ts                    # API PÚBLICA: lo único que otros módulos pueden importar
├── agenda.module.ts
├── http/                       # controladores, DTOs (re-exporta esquemas de packages/shared)
│   ├── citas.controller.ts
│   └── disponibilidad.controller.ts
├── aplicacion/                 # casos de uso / servicios (orquestan, abren transacción, publican eventos)
│   ├── agendar-cita.ts
│   ├── checkin.ts
│   └── citas.service.ts
├── dominio/                    # reglas puras, sin Nest ni BD: probadas con pruebas unitarias
│   ├── cita-maquina-estados.ts
│   ├── calculo-disponibilidad.ts
│   └── politica-inasistencia.ts
├── infra/                      # repositorios Drizzle, adaptadores externos
│   └── citas.repositorio.ts
├── eventos/                    # definición de eventos publicados + handlers de eventos ajenos
│   ├── publicados.ts
│   └── handlers/
│       └── al-registrar-pago.ts
└── jobs/                       # tareas programadas del módulo
    └── detectar-no-show.job.ts
```

Reglas:
- **`dominio/`** no importa NestJS, Drizzle ni nada de E/S → se prueba rápido y aislado (máquina de estados, cálculo de precios, disponibilidad, partición médico/centro, conversión de moneda).
- **`aplicacion/`** es donde viven las transacciones y la publicación de eventos.
- Otro módulo solo importa desde `modulos/agenda/index.ts`. Esto lo verifica **`eslint-plugin-boundaries`** en CI:

```js
// eslint.config.js (extracto)
'boundaries/element-types': ['error', {
  default: 'disallow',
  rules: [
    { from: 'modulo', allow: [['modulo-publico'], 'plataforma', 'shared'] },
    { from: 'dominio', allow: ['dominio', 'shared'] },   // dominio puro
  ],
}],
```

## 3. Nomenclatura

| Elemento | Convención | Ejemplo |
|----------|-----------|---------|
| Términos de negocio | **Español** (sin acentos en identificadores) | `Paciente`, `agendarCita`, `numeroExpediente` |
| Términos técnicos del framework | Inglés, como los usa el framework | `Controller`, `Module`, `Guard`, `Repository`, `Service` |
| Archivos | kebab-case con sufijo de rol | `citas.controller.ts`, `agendar-cita.ts` |
| Clases / tipos | PascalCase | `CitasController`, `EstadoCita` |
| Variables / funciones | camelCase | `resolverPrecio()` |
| Tablas / columnas | snake_case en español | `agenda.cita.llegada_en` |
| Eventos | `modulo.entidad.verbo_en_participio` | `agenda.cita.no_asistio` |
| Permisos | `modulo.recurso.accion` | `caja.descuento.aplicar` |
| Códigos de error | MAYÚSCULAS_CON_GUION_BAJO | `PAGO_INSUFICIENTE` |
| Rutas REST | Español, plural, kebab-case | `/cargos-pendientes` |

## 4. Herramientas

| Herramienta | Uso |
|-------------|-----|
| **pnpm** + workspaces | Gestor de paquetes |
| **Turborepo** | Tareas con caché (`build`, `lint`, `test`, `typecheck`) |
| **TypeScript** estricto | `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` |
| **ESLint** (flat config) + `eslint-plugin-boundaries` + **Prettier** | Calidad y fronteras de módulos |
| **Vitest** | Pruebas unitarias (backend y frontend) |
| **PostgreSQL 18 en CI** (servicio de GitHub Actions) | Pruebas de integración contra PostgreSQL 18 real (misma versión mayor que Neon) (RLS, triggers y EXCLUDE incluidos) |
| **Playwright** | E2E de los flujos críticos (agendar → check-in → cobro → consulta → firma → CFDI en sandbox) |
| **Drizzle Kit** | Generación de migraciones (más SQL manual para RLS, triggers y políticas) |
| **Lefthook** o Husky + lint-staged | *Hooks* de git: formato y lint en los archivos modificados |
| **commitlint** | Conventional Commits |

## 5. Scripts raíz

| Script | Qué hace |
|--------|----------|
| `pnpm dev:infra` / `dev:infra:down` | Levanta / detiene MinIO, Gotenberg y Mailpit, y crea el bucket (PostgreSQL y Redis están en Neon y Upstash) |
| `pnpm infra:verificar [--estricto]` | Verifica todos los servicios, incluida la compatibilidad del pooler de Neon con el contexto de tenant |
| `pnpm dev` | API (y luego web) con recarga en caliente; el worker: `pnpm --filter @medic/api dev:worker` |
| `pnpm db:migrate` / `db:generate` / `db:seed` / `db:reset` | Base de datos |
| `pnpm test` / `test:int` / `test:e2e` | Pruebas |
| `pnpm lint` / `typecheck` | Calidad |
| `pnpm build` | Build de todo el monorepo |

## 6. Estrategia de pruebas

| Nivel | Qué cubre | Meta |
|-------|-----------|------|
| Unitarias (dominio) | Máquina de estados de la cita, disponibilidad, resolución de precios, impuestos, partición médico/centro, conversión y redondeo de moneda, política de no-show, límites de descuento | ≥ 90 % en `dominio/` |
| Integración (con BD real) | RLS entre tenants, EXCLUDE de empalmes, trigger de nota firmada, idempotencia de cargos y pagos, outbox, permisos por endpoint | Todos los invariantes de [02](02-modelo-de-datos.md) |
| Contrato | Adaptadores de Facturama y WhatsApp contra sus *sandboxes* (manual o nocturno) | Antes de cada release |
| E2E | 5–8 recorridos críticos por rol | En cada despliegue a pruebas |

Prueba obligatoria de aislamiento: crear 2 tenants, insertar datos en ambos y verificar que cada endpoint de listado y detalle **nunca** devuelve datos del otro.
