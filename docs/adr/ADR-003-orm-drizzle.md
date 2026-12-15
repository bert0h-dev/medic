# ADR-003 · Drizzle ORM y SQL explícito

- **Estado**: Aceptado (se valida en la tarea 1.5 de la Fase 0)
- **Fecha**: 2026-12-14
- **Relacionado con**: ADR-002, arquitectura/02

## Contexto

El diseño depende de funciones de PostgreSQL que los ORM suelen ocultar: RLS con `set_config` por transacción, restricciones `EXCLUDE` con `btree_gist`, *triggers*, particionado, índices trigram, `numeric` exacto y vistas con `security_invoker`. Se necesita tipado estático compartido con el resto del código TypeScript.

## Decisión

- **Drizzle ORM** con el driver `node-postgres` (`pg`) para consultas tipadas y definición del esquema en TypeScript.
- **Drizzle Kit** genera las migraciones de tablas; las piezas que no modela (políticas RLS, triggers, EXCLUDE, particiones, roles, *grants*) se escriben como **SQL manual** en el mismo directorio de migraciones.
- `numeric` se lee como `string` y se convierte con `decimal.js` (nunca a `number`).
- Las consultas complejas de reportes se escriben con la etiqueta `sql` de Drizzle o como vistas.
- Toda consulta se ejecuta dentro de `conTransaccion(ctx, fn)`, que fija `app.tenant_id` (ADR-002).

## Alternativas consideradas

| Opción | Pros | Contras |
|--------|------|---------|
| **Drizzle** ✅ | Cercano al SQL; transacciones explícitas fáciles para RLS; ligero; buen tipado | Ecosistema más joven; migraciones automáticas menos completas (se cubren con SQL manual) |
| Prisma | Muy productivo, gran ecosistema | RLS requiere extensiones del cliente y `$transaction` con `set_config`; `Decimal` y funciones avanzadas más incómodas; binario de motor adicional |
| TypeORM | Integración clásica con NestJS | Tipado más débil, problemas conocidos de mantenimiento |
| Kysely / SQL puro | Control total | Más código repetitivo para un solo desarrollador |

## Consecuencias

- ✅ RLS, EXCLUDE y triggers conviven sin pelear con el ORM.
- ⚠️ Disciplina: cada SQL manual tiene su prueba de integración.
- 🔁 Si en la tarea 1.5 el manejo de transacciones con contexto resulta problemático, se reevalúa (con Kysely como alternativa más cercana) **antes** de escribir módulos.
