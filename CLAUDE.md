# CLAUDE.md

Guía para asistentes de IA que trabajan en este repositorio.

## Contexto

Sistema de gestión para el Centro Médico del Pacífico (2 sedes, Baja California). Lo desarrolla **una sola persona**: prefiere soluciones simples y librerías maduras, sin sobreingeniería. Idioma de trabajo: **español**.

- Análisis funcional (qué se construye): `analisis/` — empezar por `analisis/18-validacion-y-ajustes-v0.2.md`.
- Arquitectura (cómo): `docs/arquitectura/` y decisiones en `docs/adr/`. Si un cambio contradice un ADR, proponer un ADR nuevo en lugar de desviarse en silencio.
- Plan vigente: `docs/arquitectura/08-plan-fase-0.md`.

## Stack

Node 26 LTS · pnpm 12 workspaces + Turborepo · TypeScript 6 estricto · NestJS (api + worker) · React + Vite · PostgreSQL con RLS (Neon en dev/pruebas) · Drizzle · Redis/BullMQ (Upstash en dev/pruebas) · Vitest · ESLint 10 (flat) + Prettier.

**Neon y Upstash están fuera de México: solo datos sintéticos** (ADR-010). Con Neon, la app usa el endpoint con pooler y nunca hace `SET` de sesión; el tenant se fija con `set_config(..., true)` dentro de la transacción.

TypeScript está fijado en `~6.0` porque typescript-eslint aún no soporta TypeScript 7.

## Comandos

```bash
pnpm check       # formato + lint + typecheck + pruebas (correr antes de dar algo por terminado)
pnpm lint
pnpm typecheck
pnpm test
```

## Reglas que no se rompen

- **Fronteras de módulo**: un módulo del backend (`apps/api/src/modulos/*`) solo importa de otro su `index.ts`; `plataforma/` no importa módulos; `dominio/` es lógica pura (sin NestJS, BD ni colas). Lo verifica ESLint.
- **Multi-tenant**: toda tabla de negocio lleva `tenant_id` con RLS forzado; todo acceso a la BD pasa por la transacción con contexto (ADR-002).
- **Datos clínicos**: nunca se modifican ni borran (versiones, addendum, borrado lógico). Nunca van en logs, WhatsApp ni correos.
- **Dinero**: `numeric` en la BD y `decimal.js` en el código, nunca `number`. Montos siempre con su moneda (ADR-006).
- **Fechas**: instantes en UTC (`timestamptz`); se muestran en la zona de la sede (`America/Tijuana`).
- **Nomenclatura**: negocio en español sin acentos en identificadores; términos técnicos del framework en inglés.
- **Commits**: Conventional Commits en español. No hacer commits ni push sin que el usuario lo pida.
