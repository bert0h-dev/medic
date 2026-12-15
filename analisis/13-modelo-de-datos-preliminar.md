# 13 · Modelo de datos preliminar

> Modelo **conceptual**: entidades y relaciones principales. Los atributos detallados y tipos se definirán en el diseño.

## 1. Dominios

```
┌──────────────────┐  ┌───────────────────┐  ┌──────────────────┐
│  ORGANIZACIÓN    │  │  SEGURIDAD        │  │  CATÁLOGOS       │
│  organizacion    │  │  usuario          │  │  cie10           │
│  sede            │  │  rol, permiso     │  │  servicio        │
│  area            │  │  usuario_rol      │  │  lista_precios   │
│  recurso         │  │  usuario_sede     │  │  precio          │
│  (consultorio,   │  │  sesion           │  │  producto        │
│   cama, equipo)  │  │  bitacora_auditoria│ │  estudio_lab     │
└──────────────────┘  └───────────────────┘  │  analito, val_ref│
                                             └──────────────────┘
┌──────────────────┐  ┌───────────────────┐  ┌──────────────────┐
│  PERSONAS        │  │  AGENDA           │  │  CLÍNICO         │
│  paciente        │  │  horario_medico   │  │  encuentro       │
│  contacto_pac.   │  │  ausencia         │  │  (consulta/urg./ │
│  responsable     │  │  cita             │  │   hospitalización)│
│  consentimiento  │  │  cita_recurso     │  │  nota_clinica    │
│  medico          │  │  lista_espera     │  │  signos_vitales  │
│  especialidad    │  │  notificacion     │  │  diagnostico     │
│  empleado        │  └───────────────────┘  │  alergia         │
└──────────────────┘                         │  receta, receta_item│
                                             │  orden (lab/img) │
                                             │  documento       │
                                             └──────────────────┘
┌──────────────────┐  ┌───────────────────┐  ┌──────────────────┐
│  LABORATORIO     │  │  INVENTARIO       │  │  FINANZAS        │
│  orden_lab       │  │  almacen          │  │  cuenta          │
│  orden_lab_item  │  │  lote             │  │  cargo           │
│  muestra         │  │  existencia       │  │  pago, pago_forma│
│  resultado       │  │  movimiento_inv   │  │  caja, corte     │
│  resultado_valor │  │  proveedor        │  │  factura (CFDI)  │
│  equipo_lab      │  │  orden_compra     │  │  convenio        │
│  control_calidad │  │  recepcion        │  │  aseguradora     │
└──────────────────┘  │  dispensacion     │  │  poliza          │
                      │  libro_controlados│  │  liquidacion_med │
                      └───────────────────┘  └──────────────────┘
```

## 2. Entidades núcleo y relaciones

```
paciente 1───* cita *───1 medico
   │             │
   │             └───1 servicio
   │
   1───* encuentro (cada atención: consulta, urgencia, hospitalización, toma de lab)
            │
            ├──* nota_clinica (versionada, firmada)
            ├──* signos_vitales
            ├──* diagnostico ───1 cie10
            ├──* receta ──* receta_item ───1 producto
            │                    └──* dispensacion ──* movimiento_inv ──1 lote
            ├──* orden_lab ──* orden_lab_item ──1 estudio_lab
            │        └──* muestra ──* resultado ──* resultado_valor ──1 analito
            ├──* orden_imagen
            └──* cargo ───* (aplicado en) pago
                    │
                    └── factura (CFDI)
```

## 3. Decisiones de diseño importantes

| # | Decisión | Motivo |
|---|----------|--------|
| D-01 | **`encuentro`** como entidad central de la atención | Une cita, notas, órdenes y cargos; modelo usado en HL7 FHIR (`Encounter`). Una urgencia o un estudio de laboratorio sin cita también es un encuentro. |
| D-02 | **`sede_id`** en todas las tablas operativas | Multisede desde el inicio sin migraciones dolorosas. |
| D-03 | **`tenant_id`** en todas las tablas + **Row-Level Security** | ✅ *Decidido v0.2*: el cliente contempla venderlo como SaaS. Esquema compartido; RLS como defensa en profundidad. |
| D-04 | Documentos clínicos **versionados e inmutables** tras la firma | NOM-004: no se alteran. Se guarda hash del contenido firmado. |
| D-05 | Borrado **lógico** (nunca físico) en datos clínicos y financieros | Trazabilidad y retención legal. |
| D-06 | Inventario por **movimientos** (el saldo se deriva o se mantiene transaccionalmente con el movimiento) | Kárdex auditable; nunca editar existencias directamente. |
| D-07 | Precios en tabla de **listas de precios con vigencia** | Un mismo servicio tiene precio distinto por convenio y en el tiempo; el cargo guarda el precio aplicado (no se recalcula). |
| D-08 | Montos en **decimal** (nunca float); fechas en UTC | Exactitud financiera; multisede en distintas zonas. |
| D-09 | Notas clínicas con **estructura híbrida**: campos estructurados (signos, diagnósticos) + contenido semiestructurado (JSON por plantilla) | Permite plantillas por especialidad sin cambiar el esquema. |
| D-10 | Identificadores internos UUID/ULID + folios legibles por sede (EXP-000123, REC-2026-000045) | Seguridad (no enumerables) y usabilidad. |
| D-11 | Mapeo a recursos **FHIR** (Patient, Practitioner, Appointment, Encounter, Observation, MedicationRequest, ServiceRequest, DiagnosticReport) | Interoperabilidad futura. |
| D-12 | **Multimoneda**: `moneda` (MXN/USD) en listas de precios, cargos y pagos; `tipo_cambio` guardado en cada pago y CFDI; montos con su moneda original | Pacientes de EE. UU. (v0.2) |
| D-13 | **Emisor por cargo** (`emisor_id`: centro o médico externo) y partición médico/centro calculada al generar el cargo | Los médicos externos facturan a su nombre; base de liquidaciones (v0.2) |
| D-14 | **Impuestos por sede y producto** en tabla de tasas con vigencia (0 %, 8 % fronterizo, 16 %, exento) | Estímulo fronterizo y futuras sedes fuera de la frontera |
| D-15 | **Nivel de confidencialidad** en el expediente y en cada nota; marca `liberada_al_paciente` en notas | Salud mental, VIH, personal del centro; portal (v0.2) |
| D-16 | **Firma** como entidad propia: documento, versión, hash, certificado, sello de tiempo, firmante, rol (autor / co-firmante) | Co-firma de pasantes y evidencia fuerte |
| D-17 | Paciente con **identificadores múltiples** (CURP, pasaporte, licencia extranjera) e idioma preferido | Pacientes extranjeros |

## 4. Volumetría estimada (v0.2 · volumen real CMP)

| Entidad | Crecimiento anual estimado (~100 consultas/día, 80 estudios de lab/día, 30 de imagen/día) |
|---------|------|
| Pacientes | 8,000 – 15,000 nuevos (+ los migrados) |
| Citas / encuentros | ~35,000 – 45,000 (+ ~25,000 de laboratorio/imagen) |
| Notas clínicas | ~35,000 – 45,000 |
| Resultados de laboratorio (valores) | ~250,000 – 400,000 (+ 3 años migrados) |
| Movimientos de inventario | ~100,000 |
| Bitácora de auditoría | 2 – 8 millones de registros (particionado mensual) |
| Archivos (documentos, PDFs, fotos) | 20 – 60 GB |
| Imágenes DICOM (fase 4) | 0.3 – 0.6 TB |

Volumen manejable con una sola base de datos relacional bien indexada; la bitácora y los archivos son lo que más crece.
