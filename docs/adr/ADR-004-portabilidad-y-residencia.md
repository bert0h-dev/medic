# ADR-004 · Portabilidad entre nubes y residencia de datos en México

- **Estado**: Aceptado
- **Fecha**: 2026-12-14
- **Relacionado con**: analisis/18 (respuesta 7, DEC-04), RNF-25, RNF-26, arquitectura/06

## Contexto

- El cliente prefiere nube (AWS o Azure, con posible esquema híbrido) y exige que los datos clínicos y personales residan **en México** o con control claro y cumplimiento de la LFPDPPP.
- El proveedor aún no se ha elegido.
- AWS, Azure y Google Cloud tienen regiones en Querétaro, pero su catálogo de servicios en esas regiones puede ser más limitado que en las regiones antiguas.

## Decisión

1. El núcleo del sistema solo depende de: **contenedores Docker, PostgreSQL 16, Redis y una API compatible con S3**.
2. Lo específico de cada proveedor queda detrás de interfaces de `plataforma`:
   - `AlmacenArchivos` → implementación S3 (AWS S3, MinIO, GCS con interoperabilidad) y, si se elige Azure, una implementación para Blob Storage.
   - `ProveedorLlaves` (cifrado y envoltura de llaves) → archivo local en desarrollo; KMS / Key Vault / Cloud KMS en producción.
   - `ProveedorSecretos` → variables de entorno inyectadas por el orquestador.
3. Infraestructura como código con **Terraform/OpenTofu**, un módulo por proveedor y la misma interfaz de variables.
4. **Todos** los recursos con datos (BD, buckets, respaldos, logs) se crean en una **región de México**. Las integraciones externas (Meta, Facturama, PSC, correo) se declaran como encargados en el aviso de privacidad y **no reciben datos clínicos**.
5. Prohibido en el núcleo: servicios propietarios sin equivalente (funciones serverless como base de la lógica, servicios de identidad administrados, colas propietarias).

## Alternativas consideradas

| Opción | Pros | Contras |
|--------|------|---------|
| **Portable con adaptadores** ✅ | Se elige proveedor después; negociación de precio; salida posible | Se renuncia a algunos servicios administrados cómodos |
| Elegir AWS ya y usar sus servicios nativos | Algo más rápido de montar | Atadura; el cliente no ha decidido |
| Servidor local en las clínicas | Datos "en casa" | Respaldos, seguridad física, disponibilidad y portal expuesto a internet recaen en el cliente |

## Consecuencias

- ✅ Cambiar de nube es aplicar otro módulo de Terraform y migrar datos (estimado: < 1 semana).
- ✅ El ambiente local es idéntico al de producción (Compose).
- ⚠️ Antes de producción hay que validar la disponibilidad de cada servicio en la región de México del proveedor elegido.
- ⚠️ Sentry y el CDN de assets están fuera de México: no deben recibir datos personales (`beforeSend` redacta; los assets estáticos no contienen datos).
