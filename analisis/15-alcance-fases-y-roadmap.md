# 15 · Alcance, fases y roadmap (v0.2)

> **Ajustado tras la entrevista con el cliente** (ver [18](18-validacion-y-ajustes-v0.2.md)).
> Supuestos: **1 desarrollador full-stack** · presupuesto MVP **$350–450k MXN** (incluye infraestructura del primer año) · MVP en **4–5 meses** · cliente: Centro Médico del Pacífico (2 sedes).

## 1. Estrategia

- Atacar lo que **hoy no existe y más duele**: expediente clínico real, agenda conectada, cobro anticipado y comunicación por WhatsApp.
- **Farmacia y laboratorio siguen en sus sistemas actuales** durante el MVP (tienen un punto de venta y el software del analizador). Se sustituyen en fases propias.
- Los cimientos que serían caros de agregar después (multi-tenant, multisede, multimoneda, i18n, multi-emisor, bitácora, firma) se construyen **desde la semana 1**, aunque sus pantallas lleguen después.
- Primero un **piloto en una sede** y luego se extiende a la segunda.
- Un solo desarrollador implica **cero sobreingeniería**: un monolito, un repositorio, un despliegue, y librerías maduras en lugar de construir componentes propios.

## 2. Fase 0 · Cimientos (semanas 1–3)

- Monorepo (NestJS + React + paquete compartido), Docker Compose, CI (lint, pruebas, build).
- PostgreSQL con `tenant_id` + Row-Level Security, `sede_id`, migraciones y datos sintéticos.
- Autenticación con 2FA (TOTP), sesiones, RBAC, restricción por sede, bitácora de auditoría.
- i18n (es/en), manejo de monedas y zonas horarias (`America/Tijuana`).
- Catálogos: sedes, áreas, consultorios, especialidades, servicios, listas de precios (MXN/USD), impuestos por sede, CIE-10, catálogos SAT, códigos postales.
- Infraestructura como código para un ambiente de pruebas en una región de México.

## 3. Fase 1 · MVP: Consulta externa (semanas 4–20)

| Semanas | Bloque | Incluye |
|---------|--------|---------|
| 4–7 | **Pacientes y médicos** | Registro (nacionales y extranjeros), duplicados, búsqueda, aviso de privacidad, banderas (alergias, confidencialidad); médicos, especialidades, cédulas, horarios por sede, ausencias, esquema de pago (solo captura) |
| 8–11 | **Agenda** | Agenda por médico/consultorio/sede, citas y estados, modo de agenda por médico (abierta / recepción / referidos), check-in, tablero del día, pacientes sin cita, política de no-show con cargo automático |
| 12–15 | **Expediente** | Historia clínica, nota SOAP, signos vitales, CIE-10, **formularios por especialidad con plantillas JSON** (gineco-obstétrica, pediatría básica, oftalmología básica, psicología confidencial), adjuntos, línea de tiempo, notas históricas migradas, receta con folio/QR (es/en), órdenes de laboratorio e imagen impresas, **co-firma de pasantes**, **firma con certificado + sello de tiempo**, marca "liberar al paciente" |
| 16–18 | **Caja y facturación** | Cargos automáticos con emisor, **anticipos y cobro previo al check-in**, MXN/USD con tipo de cambio, formas de pago incluidas MSI (Clip/Banorte con captura manual de la referencia), descuentos por umbral y rol, cancelaciones, corte por moneda, **CFDI 4.0 del centro** (Facturama), factura global, exportación para CONTPAQi/Aspel |
| 19 | **WhatsApp** | Confirmación y recordatorio con botones (Confirmar / Cancelar), plantillas en es/en, bitácora de mensajes |
| 20 | **Salida a producción** | Migración de pacientes, citas y notas históricas; reportes básicos (ingresos, citas, productividad, corte); pruebas con usuarios; capacitación; **piloto en la sede principal** |

**Colchón**: las semanas 21–22 quedan como margen para estabilización (el mes 5 del objetivo del cliente).

### Lo que queda fuera del MVP (y por qué)

| Tema | Va en | Motivo |
|------|-------|--------|
| Autoagendamiento por portal y bot de WhatsApp | Fase 2 | Requiere el portal y pagos en línea; el MVP ya cubre recordatorios y confirmación por WhatsApp |
| Odontograma, curvas de crecimiento, cartilla de vacunación, colposcopia con imágenes | Fase 2 | Componentes visuales complejos; en el MVP se cubren con plantillas y adjuntos |
| Timbrado a nombre de médicos externos y liquidaciones | Fase 2 | Pendiente de la pregunta P-01; el MVP ya registra el emisor y la partición en cada cargo |
| Convenios empresariales | Fase 2 | 12–15 convenios; mientras tanto se cobran con lista de precios y pago posterior autorizado |
| Farmacia e inventario | Fase 3 | Tiene sistema actual; es un módulo grande (punto de venta, lotes, controlados) |
| Laboratorio e imagen | Fase 4 | Tiene sistema actual; integración con equipos y PACS |
| Telemedicina | Fase 3 | Depende del portal y de los pagos en línea |

## 4. Fase 2 · Portal del paciente y extensión clínica (≈ meses 6–8)

- **Portal del paciente bilingüe (PWA)**: autoagendamiento según reglas por médico, **anticipo en línea** (pasarela), mis citas, recetas, facturas y notas liberadas.
- **Autoagendamiento por WhatsApp** (bot) y lista de espera inteligente.
- Componentes por especialidad: **odontograma** con plan de tratamiento y presupuesto, curvas de crecimiento OMS y cartilla de vacunación, refracción y fondo de ojo, colposcopia.
- Multi-emisor: **CFDI a nombre de médicos externos** (según P-01) y **liquidación de honorarios**.
- Convenios empresariales (padrón, elegibilidad, estado de cuenta).
- Paquete de reembolso para aseguradoras y *superbill* en inglés.
- Segunda sede en producción.

## 5. Fase 3 · Farmacia, inventario y telemedicina (≈ meses 9–11)

- Productos, almacenes por sede, lotes, caducidades, FEFO, kárdex, conteos.
- Compras y recepción (con carga del XML del proveedor).
- Punto de venta con lector de código de barras, surtido de receta interna/externa, antibióticos.
- **Libro electrónico de controlados (fracciones II y III)**.
- Migración del inventario y retiro del punto de venta actual.
- **Telemedicina** para Medicina Interna, Dermatología, Psicología y Nutrición.

## 6. Fase 4 · Laboratorio e imagenología (≈ meses 12–15)

- LIS: órdenes, etiquetas, toma, listas de trabajo, captura, validación, liberación, valores críticos, laboratorios de referencia, microbiología básica.
- Integración con el **middleware de Mindray/Roche** (HL7 v2 / ASTM).
- Migración de **3 años de resultados**.
- Imagen: **Orthanc + OHIF**, worklist DICOM, reportes con plantilla, entrega por portal.
- Resultados de laboratorio e imagen en el portal.

## 7. Fase 5 · Crecimiento (mes 16+)

- Pago directo de aseguradoras.
- Integración por API con terminales Clip/Banorte.
- IA: nota asistida, resumen del historial, predicción de no-shows.
- Preparación para SaaS: alta de nuevos clientes (onboarding), facturación de suscripciones, panel del proveedor.
- Nuevas sedes (Ensenada / Playas de Tijuana).

## 8. Resumen visual

```
Mes:      1     2     3     4     5     6     7     8     9    10    11    12    13    14    15
Fase 0  ███
Fase 1     ███████████████████████▓▓    (▓ = colchón)
Fase 2                                ████████████████
Fase 3                                                  ████████████████
Fase 4                                                                    ████████████████████
          ▲                       ▲                     ▲                 ▲                   ▲
       Inicio              MVP piloto (sede 1)  Portal + 2a sede   Farmacia + tele    Lab + imagen
```

## 9. Presupuesto vs. alcance ⚠️

- El presupuesto informado cubre **Fase 0 + Fase 1** con un desarrollador más la infraestructura del primer año (con estos volúmenes se estiman entre $3,000 y $8,000 MXN/mes según el proveedor y si se incluye el almacenamiento de PACS).
- Las fases 2–5 **requieren presupuesto adicional** (pregunta P-06). Conviene presentarlo así al cliente desde ahora para evitar expectativas de "todo en 5 meses".
- Costos variables a considerar: timbres del PAC, conversaciones de WhatsApp (cobradas por Meta por plantilla/conversación), sellos de tiempo NOM-151 y comisiones de la pasarela de pago.

## 10. Fuera de alcance (definitivo)

| Tema | Motivo / alternativa |
|------|----------------------|
| Urgencias, hospitalización, quirófano | CMP es ambulatorio |
| Contabilidad general y nómina | Exportación a CONTPAQi / Aspel |
| Construir un PACS propio | Se integra Orthanc |
| Banco de sangre | No aplica |

## 11. Criterios de aceptación del MVP

1. Recepción registra un paciente nuevo (nacional o extranjero) y agenda en < 1 minuto.
2. El paciente recibe confirmación y recordatorio por WhatsApp en su idioma y puede confirmar o cancelar con un botón.
3. No se puede hacer check-in sin pago o anticipo, salvo excepción autorizada.
4. Un no-show fuera de la política genera su cargo automáticamente.
5. El médico documenta una consulta subsecuente con receta en < 3 minutos; la nota firmada lleva certificado, hash y sello de tiempo, y no puede modificarse.
6. La nota de un pasante no queda firmada hasta que el titular la co-firma.
7. Caja cobra en MXN y/o USD exactamente lo prestado, aplica descuentos solo dentro del umbral del rol, emite CFDI válido y el corte cuadra por moneda.
8. Los expedientes confidenciales (salud mental, VIH, personal del centro) solo son visibles para quien tiene permiso, y cada acceso queda en bitácora.
9. Todos los datos residen en una región de nube en México.
