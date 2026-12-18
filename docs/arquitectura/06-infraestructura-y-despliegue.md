# 06 · Infraestructura y despliegue

> La nube **aún no se elige** (ver ADR-004). Este documento describe la topología de forma neutral y su equivalente en AWS, Azure y GCP. Restricción del cliente: datos **solo en regiones de México**.

## 1. Ambientes

| Ambiente | Propósito | Datos | Dónde |
|----------|-----------|-------|-------|
| `local` | Desarrollo | Sintéticos (`tools/seed`) | API/worker/web en la máquina; **Neon** (rama `dev`) y **Upstash**; MinIO, Gotenberg y Mailpit en Docker Compose |
| `pruebas` | QA, demos al cliente, validación de integraciones (sandbox de Facturama y número de prueba de WhatsApp) | Sintéticos | Contenedores en la nube + **Neon** (rama `pruebas`) + **Upstash** (ADR-010) |
| `produccion` | Operación de CMP | Reales | Nube, región México (ADR-004); usar Neon/Upstash aquí requiere la autorización de P-11 (ADR-010 §4) |

Un ambiente de **capacitación** puede levantarse bajo demanda con la misma receta que `pruebas`.

## 2. Docker Compose local

| Servicio | Imagen | Puerto |
|----------|--------|--------|
| `s3` | `cgr.dev/chainguard/minio` (API S3). La imagen comunitaria `minio/minio` dejó de publicarse en octubre de 2025 | 9000 / 9001 |
| `gotenberg` | `gotenberg/gotenberg:8` | 3001 → 3000 |
| `mailpit` | `axllent/mailpit` (captura de correos) | 1025 (SMTP) / 8025 (UI) |
| `api` / `worker` / `web` | Se ejecutan con `pnpm dev` (recarga en caliente), no en contenedor | 3000 / — / 5173 |

PostgreSQL y Redis **no** corren en Compose: se usan Neon (rama `dev`) y Upstash con las URLs de `.env` (ADR-010). Las pruebas de integración usan Neon en local y un PostgreSQL desechable en CI. `pnpm dev:infra` levanta los servicios locales; `pnpm db:migrate && pnpm db:seed` deja la rama de Neon con el tenant CMP (semilla idempotente en `apps/api/db/semillas/cmp.ts`, con el rol dueño).

## 3. Topología de producción

```mermaid
flowchart TB
    U[Usuarios: 2 sedes + pacientes] -->|HTTPS| LB[Balanceador / proxy TLS<br/>certificado administrado]
    subgraph VPC["Red privada · región México"]
        LB --> API1[api #1]
        LB --> API2[api #2]
        WRK[worker]
        GOT[gotenberg<br/>solo red interna]
        PG[(PostgreSQL administrado<br/>PITR, cifrado)]
        RD[(Redis administrado)]
        API1 & API2 & WRK --> PG
        API1 & API2 & WRK --> RD
        WRK --> GOT
    end
    API1 & API2 & WRK --> S3[(Bucket privado<br/>cifrado + versionado)]
    API1 & API2 & WRK --> KMS[KMS / Key Vault]
    WRK -->|salida HTTPS| EXT[Facturama · WhatsApp · TSA · correo · Banxico]
    BK[(Bucket de respaldos<br/>cuenta/suscripción separada)] 
    PG -.volcado diario.-> BK
```

| Componente | AWS (mx-central-1) | Azure (Mexico Central) | GCP (northamerica-south1) |
|------------|--------------------|------------------------|---------------------------|
| Contenedores | ECS Fargate | Container Apps | Cloud Run (servicios) + Cloud Run Jobs |
| Balanceador / TLS | ALB + ACM | Ingreso de Container Apps | HTTPS Load Balancer o el dominio de Cloud Run |
| PostgreSQL | RDS PostgreSQL 18 (Single-AZ al inicio → Multi-AZ) | Flexible Server | Cloud SQL |
| Redis | ElastiCache (t4g.micro) | Azure Cache for Redis (Basic C0) | Memorystore (Basic) |
| Objetos | S3 | Blob Storage | Cloud Storage |
| Llaves / secretos | KMS + Secrets Manager | Key Vault | Cloud KMS + Secret Manager |
| Registro de imágenes | ECR | ACR | Artifact Registry |
| Logs / métricas | CloudWatch | Azure Monitor | Cloud Logging / Monitoring |

⚠️ **Antes de elegir**: confirmar que cada servicio de la tabla esté disponible en la región de México del proveedor y cotizar con el volumen de CMP. Si falta algún servicio administrado, la alternativa portable es correrlo como contenedor (Redis) o en una VM.

> Nota sobre Cloud Run: el worker necesita un proceso siempre activo (colas BullMQ); en GCP debe configurarse con CPU siempre asignada y una instancia mínima, o correr en una VM pequeña.

## 4. Dimensionamiento y costo estimado (orden de magnitud)

| Componente | Tamaño | MXN/mes aprox. |
|------------|--------|----------------|
| api × 2 | 0.5–1 vCPU, 1–2 GB c/u | 1,000 – 2,000 |
| worker + gotenberg | 0.5 vCPU, 1 GB + 1 GB | 600 – 1,200 |
| PostgreSQL | 2 vCPU, 4–8 GB, 100 GB, PITR 14 días | 1,500 – 3,500 |
| Redis | El nivel más pequeño | 300 – 600 |
| Objetos + respaldos | < 200 GB | 100 – 300 |
| Balanceador, logs, egreso | — | 400 – 900 |
| **Total infraestructura** | | **≈ 4,000 – 8,500** |
| Servicios por uso | Timbres del PAC, conversaciones de WhatsApp (Meta cobra por plantilla enviada), sellos NOM-151, Sentry (plan gratuito o básico) | Variable |

Son cifras de referencia para el presupuesto, no una cotización; validarlas con la calculadora del proveedor elegido. El ambiente de `pruebas` puede apagarse fuera de horario para ahorrar.

## 5. CI/CD (GitHub Actions)

```mermaid
flowchart LR
    PR[Pull request] --> L[lint + typecheck<br/>+ boundaries]
    L --> UT[Pruebas unitarias<br/>Vitest]
    UT --> IT[Integración<br/>PostgreSQL 18 en CI]
    IT --> B[Build de imágenes<br/>+ escaneo Trivy]
    B --> OK{¿merge a main?}
    OK -- sí --> PUSH[Push al registro]
    PUSH --> MIG1[Migraciones en pruebas]
    MIG1 --> DEP1[Despliegue en pruebas]
    DEP1 --> E2E[E2E Playwright<br/>contra pruebas]
    E2E --> TAG{¿Tag vX.Y.Z?}
    TAG -- sí --> APR[Aprobación manual]
    APR --> MIG2[Migraciones en producción]
    MIG2 --> DEP2[Despliegue gradual<br/>api 1 → api 2]
```

| Regla | Detalle |
|-------|---------|
| Rama principal | `main` siempre desplegable; trabajo en ramas cortas `feat/…`, `fix/…` con PR (aunque seas tú solo: el CI es tu revisor) |
| Commits | Conventional Commits en español (`feat(agenda): política de no-show`) |
| Migraciones | Se ejecutan como **job separado** antes del despliegue, con el rol `medic_owner`. Estrategia **expand/contract**: nunca una migración que rompa la versión anterior de la API todavía en ejecución |
| Versiones | SemVer con tags; *changelog* generado desde los commits |
| Reversa | Desplegar la imagen anterior (las migraciones son compatibles hacia atrás por expand/contract) |
| Ventana | Despliegues a producción fuera del horario de consulta, o en caliente si no hay migración pesada |

## 6. Respaldos y recuperación

| Elemento | Estrategia | Objetivo |
|----------|------------|----------|
| PostgreSQL | **PITR** administrado (14 días) + `pg_dump` cifrado diario a un bucket en **otra cuenta/suscripción** (retención 35 días diarios + 12 mensuales) | RPO ≤ 15 min (PITR), RTO ≤ 4 h |
| Objetos | Versionado del bucket + replicación o copia diaria al bucket de respaldos; *object lock* en el bucket de respaldos | Protección contra borrado y ransomware |
| Secretos / llaves | Llaves de KMS con protección contra borrado; la raíz de la CA interna se guarda fuera de línea (2 copias físicas) | — |
| Prueba de restauración | **Mensual**: restaurar el último volcado en un ambiente aislado y correr una verificación (conteos, cadena de bitácora) | Documentada en el runbook |

## 7. Observabilidad

| Señal | Herramienta | Alertas |
|-------|-------------|---------|
| Errores | Sentry (backend y frontend), sin datos personales (`beforeSend` redacta) | Error nuevo, pico de errores |
| Logs | `pino` en JSON → servicio de logs del proveedor; retención de 30 días | — |
| Salud | `/salud/vivo` y `/salud/listo` (BD, Redis, S3) | Monitor externo cada 1 min |
| Métricas de negocio | Outbox pendiente, cola de WhatsApp fallida, CFDI en error, sellos pendientes, turnos con diferencia | Panel + alerta por correo/WhatsApp interno |
| Rendimiento | Duración de peticiones (p95 por ruta), consultas lentas (`pg_stat_statements`) | p95 > 1 s durante 10 min |

## 8. Plan de contingencia (operación sin sistema)

1. **Diario a las 07:00** el worker genera un PDF por sede con la agenda del día y los datos de contacto de los pacientes citados, y lo envía a la gerencia de la sede (archivo cifrado).
2. Formatos en papel preimpresos de nota, receta y recibo, foliados.
3. Doble proveedor de internet en cada sede (recomendación al cliente).
4. Al restablecerse, se capturan las notas como `documento_clinico` (escaneo) o como notas con la fecha real del acto y la marca "captura posterior".

## 9. Runbooks a escribir antes de producción

- Restaurar la base de datos a un punto en el tiempo.
- Rotar secretos (BD, Facturama, WhatsApp, KMS).
- Revocar el acceso de un usuario de inmediato (cerrar todas sus sesiones).
- Responder a un incidente de seguridad / notificación de vulneración.
- Reprocesar eventos del outbox o mensajes fallidos.
- Alta de una nueva sede.
