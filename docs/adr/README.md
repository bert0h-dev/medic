# Registro de decisiones de arquitectura (ADR)

Cada ADR documenta **una** decisión: el contexto, lo que se decidió, las alternativas y sus consecuencias. Los ADR aceptados no se editan: si una decisión cambia, se escribe uno nuevo que **reemplaza** al anterior y se actualiza el estado de ambos.

| ADR | Título | Estado | Fecha |
|-----|--------|--------|-------|
| [001](ADR-001-monolito-modular.md) | Monolito modular con eventos de dominio y outbox | Aceptado | 2026-12-14 |
| [002](ADR-002-multi-tenant-rls.md) | Multi-tenant con esquema compartido y Row-Level Security | Aceptado | 2026-12-14 |
| [003](ADR-003-orm-drizzle.md) | Drizzle ORM y SQL explícito | Aceptado (se revisa en la tarea 1.5) | 2026-12-14 |
| [004](ADR-004-portabilidad-y-residencia.md) | Portabilidad entre nubes y residencia de datos en México | Aceptado | 2026-12-14 |
| [005](ADR-005-firma-electronica.md) | Firma con CA interna, PIN y sello de tiempo; e.firma opcional | Propuesto (pendiente de jurídico, P-03) | 2026-12-14 |
| [006](ADR-006-multimoneda.md) | Multimoneda: una moneda por cuenta, pagos convertidos | Aceptado | 2026-12-14 |
| [007](ADR-007-autenticacion.md) | Autenticación propia con sesiones opacas y TOTP | Aceptado | 2026-12-14 |
| [008](ADR-008-formularios-clinicos.md) | Formularios clínicos con JSON Schema versionado | Aceptado | 2026-12-14 |
| [009](ADR-009-migracion-de-datos.md) | Migración por etapas con área de preparación (staging) | Aceptado | 2026-12-14 |
| [010](ADR-010-neon-y-upstash.md) | Neon (PostgreSQL) y Upstash (Redis) para desarrollo y pruebas | Aceptado en dev/pruebas · producción pendiente (P-11) | 2026-12-14 |
| [011](ADR-011-resolucion-de-tenant-y-sesion.md) | Resolución del tenant en el login y de la sesión bajo RLS | Aceptado | 2026-12-17 |

## Plantilla

```markdown
# ADR-NNN · Título

- **Estado**: Propuesto | Aceptado | Reemplazado por ADR-XXX | Descartado
- **Fecha**: AAAA-MM-DD
- **Relacionado con**: requerimientos, otros ADR

## Contexto
¿Qué problema o fuerza obliga a decidir?

## Decisión
Lo que se hará, en términos concretos.

## Alternativas consideradas
| Opción | Pros | Contras |

## Consecuencias
Positivas, negativas y lo que habrá que vigilar.
```
