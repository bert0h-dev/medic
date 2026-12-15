# Documentación técnica · Sistema CMP

> Sistema de gestión para el **Centro Médico del Pacífico** (Rosarito / Tijuana, B.C.).
> El análisis funcional vive en [`../analisis/`](../analisis/00-INDICE.md) (v0.2). Aquí está **cómo** se construye.

## Contenido

| Carpeta / archivo | Qué contiene |
|-------------------|--------------|
| [01-informacion-recolectada.md](01-informacion-recolectada.md) | Respuestas del Director Médico al cuestionario (fuente de requerimientos) |
| **[arquitectura/](arquitectura/00-vision-general.md)** | Arquitectura detallada |
| ├ [00 · Visión general](arquitectura/00-vision-general.md) | Principios, atributos de calidad, diagramas de contexto y contenedores |
| ├ [01 · Módulos y eventos](arquitectura/01-modulos-y-eventos.md) | Catálogo de módulos, dependencias permitidas, API pública, eventos de dominio |
| ├ [02 · Modelo de datos](arquitectura/02-modelo-de-datos.md) | Esquemas, tablas, restricciones, RLS, índices (definitivo para el MVP) |
| ├ [03 · Seguridad y acceso](arquitectura/03-seguridad-y-acceso.md) | Autenticación, sesiones, permisos, confidencialidad, auditoría, firma |
| ├ [04 · Flujos clave](arquitectura/04-flujos-clave.md) | Diagramas de secuencia y máquinas de estado |
| ├ [05 · API y convenciones](arquitectura/05-api-y-convenciones.md) | REST, errores, paginación, idempotencia, dinero, fechas, webhooks |
| ├ [06 · Infraestructura y despliegue](arquitectura/06-infraestructura-y-despliegue.md) | Ambientes, contenedores, CI/CD, respaldos, observabilidad, costos |
| ├ [07 · Estructura del monorepo](arquitectura/07-estructura-del-monorepo.md) | Carpetas, estructura interna de módulos, nomenclatura, herramientas |
| └ [08 · Plan de la Fase 0](arquitectura/08-plan-fase-0.md) | Backlog de las semanas 1–3, con orden y criterios de terminado |
| **[adr/](adr/README.md)** | Registro de decisiones de arquitectura (ADR-001 a ADR-010) |

## Resumen de la arquitectura en una página

- **Monolito modular** en **NestJS** (TypeScript) + SPA **React**. Un repositorio (pnpm + Turborepo), una imagen de backend que corre como `api` o como `worker`.
- **PostgreSQL 18** (Neon en dev/pruebas) como fuente única de verdad: un esquema por módulo, **multi-tenant con Row-Level Security**, restricciones de exclusión para evitar citas empalmadas y bitácora particionada.
- **Redis + BullMQ** para colas, recordatorios y el *outbox* de eventos de dominio.
- **Almacenamiento con API S3** para documentos y PDFs (generados con **Gotenberg**).
- **Portable entre nubes**; producción solo en **regiones de México** (ADR-004). En desarrollo y pruebas: **Neon** (PostgreSQL) y **Upstash** (Redis) con datos sintéticos (ADR-010).
- Integraciones detrás de adaptadores: **Facturama** (CFDI 4.0, multi-emisor), **WhatsApp Cloud API**, correo, **TSA / PSC NOM-151** (sellos de tiempo), Banxico (tipo de cambio).
- Pensado para **un solo desarrollador**: pocas piezas, librerías maduras, la base de datos hace cumplir las reglas críticas y las pruebas automatizadas cubren cobros, firma y permisos.

## Cómo mantener esta documentación

- Toda decisión que cambie la arquitectura → **nuevo ADR** (no se editan los aceptados; se marcan como *reemplazados*).
- El modelo de datos de [02](arquitectura/02-modelo-de-datos.md) es el contrato del MVP; el esquema real vive en las migraciones de Drizzle. Si divergen, **manda la migración** y se actualiza el documento en el mismo PR.
- Los diagramas están en **Mermaid** dentro del Markdown para versionarlos con el código.
