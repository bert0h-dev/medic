# ADR-011 · Resolución del tenant en el login y de la sesión bajo RLS

- **Estado**: Aceptado
- **Fecha**: 2026-12-17
- **Relacionado con**: ADR-002, ADR-007, ADR-010, arquitectura/03 §2

## Contexto

- Con RLS forzado (ADR-002) toda consulta necesita `app.tenant_id`, pero en el login y al validar una cookie todavía no se sabe a qué tenant pertenece el usuario.
- El rol dueño de Neon no tiene `BYPASSRLS` y `FORCE ROW LEVEL SECURITY` le aplica; `medic_app` tampoco. No hay un rol que "se salte" la RLS, y no se quiere crear uno.
- Con el pooler de Neon (modo transacción) no se puede usar estado de sesión: solo `set_config(..., true)` dentro de la transacción (ADR-010).
- Hoy solo existe CMP, pero el modelo es multi-tenant.

## Decisión

1. **El tenant se identifica por su slug en el cuerpo del login**: `POST /auth/login { tenant, email, contrasena }`.
2. **Dos políticas `FOR SELECT` adicionales**, cada una abre una sola fila identificada por un valor local a la transacción:
   - `organizacion.tenant`: `resolver_slug` (`slug = app.tenant_slug`). El login fija `app.tenant_slug`, lee `id` y `estado` (solo `activo` entra) y entonces fija `app.tenant_id`.
   - `identidad.sesion`: `resolver_token` (`token_hash = app.token_hash`). Si Redis no tiene la sesión, el middleware la busca en la BD por su hash y a partir de ahí fija `app.tenant_id`.
3. Sin funciones `SECURITY DEFINER`: las políticas son visibles y probables con las mismas pruebas de RLS que el resto. El slug y el hash no son secretos que se puedan enumerar: la política devuelve la fila solo si se conoce el valor exacto.
4. Respuesta única `CREDENCIALES_INVALIDAS` (y tiempo igualado con un hash Argon2id ficticio) para tenant, correo o contraseña incorrectos, para no revelar qué existe.

## Alternativas consideradas

| Opción | Pros | Contras |
|--------|------|---------|
| **Slug en el login + políticas de resolución** ✅ | Sin nada de infraestructura extra; funciona con Neon y pooler; auditable | Dos políticas más que mantener; el usuario debe conocer el slug |
| Subdominio por tenant (`cmp.app…`) | Sin campo en el login | DNS y certificados comodín; cookies por dominio; complica dev y pruebas |
| Una instancia (BD) por tenant | Aislamiento total | Operación multiplicada por tenant; contradice ADR-002 |
| Funciones `SECURITY DEFINER` | Una sola función por búsqueda | El dueño está sujeto a FORCE RLS en Neon, así que habría que quitar FORCE o crear un rol con `BYPASSRLS`; superficie de privilegios mayor |
| Tabla global de slugs/correos sin RLS | Búsqueda directa | Duplica datos y debe mantenerse sincronizada; correos de todos los tenants en una tabla sin aislamiento |

## Consecuencias

- ✅ La resolución usa la misma transacción y el mismo mecanismo (`set_config` local) que el resto del acceso a datos.
- ✅ Las pruebas E2E (`auth.int.spec.ts`) cubren tenant ajeno, sesión revocada y expirada.
- ⚠️ Cualquier tabla futura que deba resolverse antes del tenant necesita su propia política explícita; no se debe ampliar `resolver_*` más allá de una fila por valor exacto.
- ⚠️ `sesion.segundo_factor_en` ya existe; la tarea 2.4 la dejará en `null` hasta verificar el TOTP.
