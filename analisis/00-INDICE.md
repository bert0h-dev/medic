# Análisis del Sistema de Gestión para Centro Médico

> Documento de análisis previo al desarrollo. Aquí no hay código: hay investigación, requerimientos, alcances, propuestas e ideas para decidir **qué** se construye antes de decidir **cómo**.
>
> Fecha: 2026-12-14 · Estado: **v0.2, validado con el Director Médico del Centro Médico del Pacífico (CMP). Listo para la arquitectura detallada.**
>
> 👉 **Empieza por [18 · Validación y ajustes v0.2](18-validacion-y-ajustes-v0.2.md)**: resume qué cambió tras la entrevista y las decisiones tomadas.

## Cómo leer esta carpeta

| # | Documento | Qué contiene |
|---|-----------|--------------|
| 01 | [Contexto y objetivos](01-contexto-y-objetivos.md) | Problema, tipo de centro médico, objetivos de negocio, supuestos |
| 02 | [Actores, roles y permisos](02-actores-roles-y-permisos.md) | Quién usa el sistema y qué puede hacer cada quien (matriz RBAC) |
| 03 | [Pacientes y expediente clínico](03-pacientes-y-expediente-clinico.md) | Registro de pacientes, expediente clínico electrónico, consulta médica |
| 04 | [Médicos y personal](04-medicos-y-personal.md) | Médicos, especialidades, enfermería, horarios, honorarios |
| 05 | [Agenda y citas](05-agenda-y-citas.md) | Agendamiento, confirmaciones, lista de espera, recordatorios |
| 06 | [Áreas y servicios](06-areas-y-servicios.md) | Consultorios, urgencias, hospitalización, quirófano, imagenología |
| 07 | [Farmacia e inventario](07-farmacia-e-inventario.md) | Recetas, dispensación, lotes, caducidades, controlados, compras |
| 08 | [Laboratorio](08-laboratorio.md) | Órdenes, toma de muestras, resultados, validación, equipos |
| 09 | [Caja, facturación y convenios](09-caja-facturacion-y-convenios.md) | Cobros, CFDI, aseguradoras, convenios empresariales, paquetes |
| 10 | [Reportes e indicadores](10-reportes-e-indicadores.md) | KPIs, tableros, reportes regulatorios |
| 11 | [Requerimientos no funcionales](11-requerimientos-no-funcionales.md) | Rendimiento, disponibilidad, usabilidad, respaldos |
| 12 | [Normatividad, seguridad y privacidad](12-normatividad-seguridad-y-privacidad.md) | NOMs, protección de datos, auditoría, cumplimiento |
| 13 | [Modelo de datos preliminar](13-modelo-de-datos-preliminar.md) | Entidades principales y relaciones |
| 14 | [Arquitectura y stack propuesto](14-arquitectura-y-stack-propuesto.md) | Stack decidido (NestJS + React + PostgreSQL), nube portable, integraciones |
| 15 | [Alcance, fases y roadmap](15-alcance-fases-y-roadmap.md) | MVP para 1 desarrollador, fases, qué queda fuera |
| 16 | [Mejoras e ideas](16-mejoras-e-ideas.md) | Funcionalidades de valor agregado y diferenciadores |
| 17 | [Riesgos y preguntas abiertas](17-riesgos-y-preguntas-abiertas.md) | Riesgos y cuestionario original (ya respondido) |
| 18 | [Validación y ajustes v0.2](18-validacion-y-ajustes-v0.2.md) | Respuestas del cliente → impacto → ajustes, decisiones y preguntas pendientes |

## Convenciones

- **RF-XXX-NN**: Requerimiento funcional (XXX = módulo).
- **RNF-NN**: Requerimiento no funcional.
- **Prioridad (MoSCoW)**: **M** = Must (indispensable para el MVP), **S** = Should (importante), **C** = Could (deseable), **W** = Won't (fuera de alcance por ahora).
- 💡 = idea o mejora propuesta · ⚠️ = riesgo o punto a validar · 📜 = implicación normativa.

## Contexto confirmado

**Centro Médico del Pacífico**: centro ambulatorio de especialidades con laboratorio, imagen (rayos X y ultrasonido) y farmacia, **2 sedes** (Rosarito y Zona Río, Tijuana, B.C.) con plan de llegar a 4–5. Opera en México: aplica la normatividad mexicana (NOM-004, NOM-024, COFEPRIS, SAT/CFDI, LFPDPPP), además de particularidades de la frontera (IVA del 8 %, pacientes de EE. UU., zona horaria `America/Tijuana`).

**Decisiones de ejecución**: 1 desarrollador · NestJS + React + PostgreSQL · nube portable con datos solo en México · bilingüe (es/en) y multimoneda (MXN/USD).

## Siguiente paso

1. ✅ Cuestionario respondido por el cliente ([docs/01](../docs/01-informacion-recolectada.md)).
2. ✅ Alcance del MVP ajustado ([15](15-alcance-fases-y-roadmap.md)) y stack decidido ([14](14-arquitectura-y-stack-propuesto.md)).
3. ✅ **Arquitectura detallada** en [`docs/`](../docs/README.md): ADRs, modelo de datos, diagramas, estructura del monorepo y plan de la Fase 0.
4. ▶️ Iniciar la **Fase 0** ([plan](../docs/arquitectura/08-plan-fase-0.md)) y los trámites de la semana 1.
5. En paralelo: resolver las preguntas P-01 a P-10 de [18](18-validacion-y-ajustes-v0.2.md) §7 (no bloquean la arquitectura).
