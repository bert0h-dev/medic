# 00 · Visión general de la arquitectura

## 1. Objetivo

Definir una arquitectura que **una sola persona** pueda construir en 4–5 meses y operar con tranquilidad, que cumpla con la NOM-004, la NOM-024 y la LFPDPPP, que mantenga los datos en México, y que pueda crecer a 4–5 sedes y, más adelante, a SaaS para otras clínicas, **sin reescribirse**.

## 2. Principios

| # | Principio | En la práctica |
|---|-----------|----------------|
| P1 | **Simplicidad primero** | Un monolito, una base de datos, un repositorio. Ninguna pieza que no se necesite en los próximos 12 meses. |
| P2 | **La base de datos protege las reglas críticas** | RLS por tenant, restricciones de exclusión anti-empalme, *triggers* de inmutabilidad en notas firmadas, `CHECK` en montos y estados. Si el código falla, los datos no se corrompen. |
| P3 | **Fronteras de módulo estrictas** | Un módulo no lee las tablas de otro; usa su API pública o sus eventos. Se verifica con reglas de lint en CI. |
| P4 | **Todo efecto externo es asíncrono e idempotente** | WhatsApp, CFDI y sellos de tiempo se ejecutan desde el *outbox* y la cola, con reintentos e idempotencia. |
| P5 | **Nada clínico se modifica ni se borra** | Versiones, *addendum*, borrado lógico y bitácora append-only. |
| P6 | **Portabilidad** | Solo contenedores, PostgreSQL, Redis y API S3 en el núcleo; lo específico de cada nube va detrás de un adaptador. |
| P7 | **Configurable, no programado** | Precios, impuestos, políticas de no-show, plantillas clínicas, mensajes y permisos son datos, no código. |
| P8 | **Seguro por defecto** | 2FA, mínimo privilegio, cifrado, URL firmadas, cero datos clínicos en WhatsApp o en logs. |

## 3. Atributos de calidad prioritarios

| Atributo | Escenario medible | Tácticas |
|----------|-------------------|----------|
| **Integridad** | Una nota firmada no puede alterarse, ni siquiera con SQL directo del rol de la aplicación | *Trigger* de inmutabilidad + hash + firma + sello de tiempo |
| **Confidencialidad** | Un usuario sin relación de atención no ve el expediente de un paciente de Psicología | RLS (tenant) + guard de acceso clínico + niveles de confidencialidad + bitácora de lectura |
| **Correctitud financiera** | El corte de caja cuadra al centavo por moneda; ningún cargo se pierde | `numeric`, transacciones ACID, cargos generados por eventos, conciliación por pruebas |
| **Disponibilidad** | ≥ 99.5 % en horario de operación | Servicios administrados, 2 réplicas de la API, health checks, PITR |
| **Rendimiento** | p95 < 1 s en búsqueda de paciente, agenda y expediente | Índices `pg_trgm`, consultas acotadas por sede/fecha, caché de catálogos |
| **Mantenibilidad** | Un desarrollador puede cambiar un módulo sin romper otro | Monolito modular, tipos compartidos, pruebas de integración con PostgreSQL real |
| **Portabilidad** | Mudar de nube en < 1 semana | Docker + Terraform por proveedor + adaptadores |

## 4. Diagrama de contexto

```mermaid
flowchart LR
    subgraph Personas
        REC[Recepción / Caja]
        MED[Médicos y pasantes]
        ENF[Enfermería]
        DIR[Dirección / Gerentes de sede]
        PAC[Pacientes MX y EE. UU.]
    end

    SIS((Sistema CMP))

    subgraph Externos
        WA[WhatsApp Cloud API<br/>Meta]
        PAC_SAT[Facturama<br/>PAC CFDI 4.0]
        TSA[TSA / PSC NOM-151<br/>sellos de tiempo]
        BXM[Banxico SIE<br/>tipo de cambio]
        MAIL[Proveedor de correo]
        CONT[CONTPAQi / Aspel<br/>exportación]
        LEG[Sistemas actuales<br/>migración]
    end

    REC & MED & ENF & DIR -->|navegador| SIS
    PAC -->|WhatsApp / correo<br/>portal en fase 2| SIS
    SIS --> WA
    WA -->|webhooks: respuestas, estados| SIS
    SIS --> PAC_SAT
    SIS --> TSA
    SIS --> BXM
    SIS --> MAIL
    SIS -.->|XML + pólizas| CONT
    LEG -.->|importación única| SIS
```

## 5. Diagrama de contenedores

```mermaid
flowchart TB
    subgraph Cliente
        WEB[apps/web<br/>React SPA del personal]
        PORTAL[apps/portal<br/>React PWA del paciente<br/><i>fase 2</i>]
    end

    PROXY[Proxy inverso / balanceador<br/>TLS, HSTS]

    subgraph Backend["Backend (misma imagen Docker)"]
        API[api<br/>NestJS + Fastify<br/>REST + WebSocket]
        WRK[worker<br/>NestJS<br/>BullMQ, outbox, cron]
    end

    PG[(PostgreSQL 17<br/>Neon en dev/pruebas<br/>esquemas por módulo<br/>RLS por tenant)]
    RD[(Redis<br/>colas, caché,<br/>límite de peticiones)]
    S3[(Almacenamiento S3<br/>documentos, PDFs)]
    GOT[Gotenberg<br/>HTML → PDF]
    KMS[Gestor de llaves<br/>KMS / Key Vault]

    WEB & PORTAL --> PROXY --> API
    API --> PG
    API --> RD
    API -->|URL firmadas| S3
    WRK --> PG
    WRK --> RD
    WRK --> S3
    WRK --> GOT
    API --> KMS
    WRK --> KMS
    WRK -->|HTTPS| EXT[Integraciones externas]
    EXT -->|webhooks| PROXY
```

| Contenedor | Responsabilidad | Escala |
|------------|-----------------|--------|
| `web` | SPA estática (assets sin datos de pacientes) | Archivos estáticos detrás del proxy o en un bucket |
| `api` | HTTP: autenticación, reglas de negocio, transacciones, WebSocket para tableros | 2 réplicas (alta disponibilidad) |
| `worker` | Procesa el outbox, colas (WhatsApp, CFDI, PDFs, sellos), tareas programadas (no-show, recordatorios, sellado de bitácora, tipo de cambio) | 1 réplica (los jobs son idempotentes, así que se puede escalar) |
| `gotenberg` | Renderiza PDFs desde HTML; solo accesible en la red interna | 1 réplica |
| PostgreSQL | Fuente única de verdad | Administrado, con PITR |
| Redis | Colas BullMQ, caché de catálogos y permisos, *rate limiting* | Administrado (nivel pequeño) |
| S3 | Adjuntos, PDFs, XML de CFDI, evidencias de consentimiento | Bucket privado, cifrado, con versionado |

## 6. Vista de módulos (resumen)

Ver detalle en [01 · Módulos y eventos](01-modulos-y-eventos.md).

```mermaid
flowchart LR
    subgraph Núcleo
        ID[identidad]
        ORG[organizacion]
        CAT[catalogos]
        AUD[auditoria]
        PLA[plataforma<br/>outbox, folios, archivos, pdf]
    end
    subgraph Clínico
        PAC[pacientes]
        MED[medicos]
        AGE[agenda]
        EXP[expediente]
        FIR[firma]
    end
    subgraph Financiero
        CAJ[caja]
        FAC[facturacion]
    end
    NOT[notificaciones]
    REP[reportes]

    AGE --> PAC & MED & CAT
    AGE -->|abre encuentro| EXP
    AGE -->|solicita cargo| CAJ
    EXP --> PAC & MED & CAT & FIR
    CAJ --> CAT & PAC
    FAC --> CAJ
    NOT -.eventos.-> AGE
    CAJ -.eventos.-> AGE
    REP -.vistas de solo lectura.-> PG[(BD)]
```

## 7. Decisiones de arquitectura

| ADR | Decisión |
|-----|----------|
| [ADR-001](../adr/ADR-001-monolito-modular.md) | Monolito modular con eventos de dominio y outbox transaccional |
| [ADR-002](../adr/ADR-002-multi-tenant-rls.md) | Multi-tenant con esquema compartido + Row-Level Security |
| [ADR-003](../adr/ADR-003-orm-drizzle.md) | Drizzle ORM y SQL explícito |
| [ADR-004](../adr/ADR-004-portabilidad-y-residencia.md) | Portabilidad entre nubes y residencia de datos en México |
| [ADR-005](../adr/ADR-005-firma-electronica.md) | Firma con CA interna + PIN + sello de tiempo; e.firma opcional |
| [ADR-006](../adr/ADR-006-multimoneda.md) | Multimoneda: la cuenta tiene una moneda; los pagos se convierten |
| [ADR-007](../adr/ADR-007-autenticacion.md) | Autenticación propia: sesiones opacas + TOTP |
| [ADR-008](../adr/ADR-008-formularios-clinicos.md) | Formularios clínicos con JSON Schema versionado |
| [ADR-009](../adr/ADR-009-migracion-de-datos.md) | Migración de datos por etapas con área de preparación (staging) |
| [ADR-010](../adr/ADR-010-neon-y-upstash.md) | Neon y Upstash en desarrollo y pruebas; producción pendiente de residencia |

## 8. Fuera del alcance de esta arquitectura (por ahora)

- Microservicios, Kubernetes, *event sourcing*, CQRS con bases separadas.
- Búsqueda con Elasticsearch/OpenSearch (PostgreSQL basta para el volumen actual).
- Modo offline completo (se cubre con un plan de contingencia impreso; ver [06](06-infraestructura-y-despliegue.md)).
- HL7 FHIR expuesto (el modelo es compatible; la API FHIR va en fases posteriores).
