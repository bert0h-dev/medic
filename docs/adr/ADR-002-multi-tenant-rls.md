# ADR-002 · Multi-tenant con esquema compartido y Row-Level Security

- **Estado**: Aceptado
- **Fecha**: 2026-12-14
- **Relacionado con**: analisis/18 (respuesta 5, DEC-02), analisis/13 (D-03)

## Contexto

CMP es hoy el único cliente, pero contempla vender el sistema como SaaS a otras clínicas. Agregar multi-tenancy después obliga a tocar todas las tablas, consultas y pruebas; agregarlo desde el inicio cuesta poco. Además, una fuga de datos entre clínicas sería un incidente grave de datos sensibles de salud.

## Decisión

1. **Esquema compartido**: una sola base de datos; cada tabla de negocio tiene `tenant_id uuid not null`.
2. **Row-Level Security** habilitado y **forzado** en todas esas tablas, con la política `tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid` en `USING` y `WITH CHECK`. El `nullif` es necesario: en conexiones reutilizadas el parámetro queda en `''` tras una transacción y `''::uuid` falla en lugar de devolver 0 filas.
3. La aplicación se conecta con `medic_app` (`NOBYPASSRLS`, no es dueño de las tablas). Las migraciones usan `medic_owner`.
4. Cada petición/job abre una transacción y fija `set_config('app.tenant_id', $1, true)` (local a la transacción, seguro con *pooling*).
5. El `tenant_id` se toma de la **sesión** del usuario (nunca de un parámetro del cliente).
6. Prueba automatizada en CI: toda tabla con `tenant_id` debe tener RLS habilitado y forzado; prueba E2E con dos tenants.
7. Los catálogos globales (CIE-10, SAT, códigos postales, permisos) no tienen `tenant_id` y son de solo lectura para `medic_app`.

## Alternativas consideradas

| Opción | Pros | Contras |
|--------|------|---------|
| **Esquema compartido + RLS** ✅ | Una sola migración para todos; barato; la BD bloquea fugas aunque el código olvide un filtro | Hay que cuidar la propagación del contexto; tablas grandes con datos de todos |
| Filtro `tenant_id` solo en el código | Simple | Un olvido = fuga de datos entre clínicas |
| Un esquema por tenant | Aislamiento lógico fuerte | Migraciones N veces; complejo con Drizzle |
| Una base de datos por tenant | Aislamiento máximo; residencia por cliente | Costo y operación multiplicados; prematuro |
| Sin multi-tenant | Lo más simple hoy | Reescritura costosa si se concreta el SaaS |

## Consecuencias

- ✅ Aislamiento garantizado por PostgreSQL; consultas sin `tenant_id` explícito devuelven 0 filas en lugar de datos ajenos.
- ✅ Vender a otra clínica = alta de un tenant.
- ⚠️ Todo acceso a la BD debe pasar por el helper de transacción con contexto (incluidos jobs y scripts); el acceso directo al pool queda prohibido por lint.
- ⚠️ Ligero costo de rendimiento de RLS: se mitiga con `tenant_id` como primera columna de los índices.
- 🔜 Un cliente grande que exija aislamiento total podrá recibir su propia base de datos con el mismo esquema (el código no cambia).
