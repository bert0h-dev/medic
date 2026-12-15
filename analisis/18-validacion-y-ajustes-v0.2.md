# 18 · Validación con el cliente y ajustes (v0.2)

> Fuente: [docs/01-informacion-recolectada.md](../docs/01-informacion-recolectada.md), respuestas del Director Médico del **Centro Médico del Pacífico (CMP)**, Rosarito / Tijuana, B.C.
> Más decisiones internas del 2026-12-14: **un solo desarrollador**, stack **NestJS + React**, **nube aún sin decidir** (diseño portable), **pacientes de EE. UU. con inglés y USD**.
>
> Estado: **v0.2 · análisis validado, listo para diseñar la arquitectura**

## 1. Veredicto general

El análisis v0.1 **se sostiene en lo funcional**: los módulos, flujos y la normatividad aplican tal cual. Lo que cambia es:

1. **Cuánto cabe en el MVP**: el presupuesto alcanza para 1 desarrollador, no para 3–4. El roadmap se rehízo (ver [15](15-alcance-fases-y-roadmap.md)).
2. **Decisiones de arquitectura que antes eran opcionales ahora son obligatorias desde el día 1**: multisede, multi-tenant (futuro SaaS), multimoneda, bilingüe, facturación con varios emisores y datos alojados en México.
3. **Prioridades que suben**: cobro anticipado y cargo por no presentarse, co-firma de pasantes, firma con evidencia fuerte, agenda abierta configurable por médico y confidencialidad reforzada.
4. **Particularidades de la frontera**: posible IVA del 8 % por el estímulo de la región fronteriza norte, zona horaria `America/Tijuana` con horario de verano, y pacientes extranjeros sin CURP ni RFC mexicano.

## 2. Perfil confirmado del cliente

| Dato | Supuesto v0.1 | Real (CMP) | Impacto |
|------|---------------|------------|---------|
| Tipo de centro | B (consulta + auxiliares) | **B + D**: consulta de especialidades + laboratorio + imagen + farmacia, **2 sedes** → 4–5 en 2–3 años | Multisede **activo desde el MVP** |
| Hospitalización / quirófano | Posible (tipo C) | **No** | Se eliminan del roadmap (urgencias, ADT, quirófano → W) |
| Consultorios / médicos | 10–30 / ? | 18 consultorios (12 + 6) / 22 médicos | Escala pequeña |
| Consultas/día | 100–500 | **85–110** | Carga baja → infraestructura modesta y barata |
| Laboratorio | ? | 70–90 estudios/día | Bajo volumen |
| Imagen | ? | 25–35/día (rayos X digital + ultrasonido), PACS básico del fabricante | PACS: integrar Orthanc (fase posterior) |
| Farmacia | ? | Venta al público + surtido interno, **misma razón social**, 1,800–2,200 SKU, fracciones **II y III** | Libro electrónico de controlados |
| SaaS | Opcional | **Sí, a futuro** | Multi-tenant en el modelo desde el inicio |
| Presupuesto MVP | ? | **$350–450k MXN**, desarrollo + infraestructura del primer año | MVP recortado y realista |
| Fecha MVP | 4–5 meses (equipo de 3–4) | **4–5 meses, 1 desarrollador** | Ver roadmap nuevo |

## 3. Análisis de cada respuesta → ajuste

| # | Respuesta del cliente | ¿Requiere ajuste? | Ajuste aplicado | Docs |
|---|----------------------|:----------------:|-----------------|------|
| 1 | Ambulatorio de especialidades, sin hospitalización | Sí | Urgencias, hospitalización y quirófano pasan a **W** (fuera de alcance) | 06, 15 |
| 2 | 2 sedes → 4–5 | Sí | Multisede deja de ser "preparado" y queda **activo**: catálogos globales con precios y horarios por sede, inventario por sede, reportes consolidados y por sede | 01, 13 |
| 3 | Volúmenes bajos | Sí | Se reducen metas de concurrencia (RNF-05: ~60 usuarios simultáneos) y el dimensionamiento de infraestructura | 11, 14 |
| 4 | Sistemas actuales pobres; migrar pacientes, citas, 3 años de laboratorio, inventario, catálogos | Sí | Migración por etapas, ligada a cada módulo. Notas antiguas en Word/PDF → se adjuntan como **documentos históricos** (no se convierten a notas estructuradas) | 15 |
| 5 | SaaS multi-tenant a futuro | Sí | `tenant_id` en todas las tablas + **Row-Level Security** de PostgreSQL desde el día 1, aunque solo exista un tenant (CMP) | 13, 14 |
| 6 | $350–450k MXN, 4–5 meses | **Sí, crítico** | Roadmap para 1 desarrollador; farmacia y laboratorio siguen operando con sus sistemas actuales hasta sus fases | 15, 17 |
| 7 | Nube; datos en México | Sí | Solo regiones en México (Querétaro). Diseño **portable** (contenedores + PostgreSQL + API S3) para elegir AWS, Azure o GCP al desplegar | 12, 14 |
| 8 | 11 especialidades; formularios especiales de odontología, gineco/colposcopia, pediatría, oftalmología | Sí | Motor de **formularios por especialidad** (plantillas JSON) en el MVP; componentes visuales especiales (odontograma, curvas de crecimiento, cartilla) en fase 2 | 03 |
| 9 | Médicos mixtos; % 60/40, 70/30, renta + %, honorario por acto | Sí | Motor de **esquemas de pago por médico** (3 tipos); el cálculo de liquidaciones va en fase 2, pero el cargo guarda desde el MVP la partición médico/centro | 04, 09 |
| 10 | Médicos externos facturan a su nombre | **Sí, importante** | Facturación **multi-emisor**: cada cargo tiene un emisor (centro o médico). Ver pregunta P-01 | 09, 13 |
| 11 | Pasantes con co-firma | Sí | RF-ECE-08 sube a **M** (MVP); flujo borrador → firmado por pasante → co-firmado por titular | 02, 03 |
| 12 | Telemedicina (Med. Interna, Dermatología, Psicología, Nutrición) | Sí | Sube de C a **S**; fase 3 | 03, 15 |
| 13 | Firma: e.firma o simple con certificado; evidencia hash + timestamp + certificado | **Sí** | Se descarta la opción "solo PIN". Nueva propuesta: **certificado por médico emitido por una CA interna + PIN + sello de tiempo**, con e.firma (FIEL) opcional | 12 |
| 14 | Cobro **antes** de la consulta (pago posterior solo en convenios o aseguradoras) | Sí | Check-in exige pago o anticipo, salvo que el paciente venga por convenio. RF-CAJ-04 (anticipos) sube a **M** | 05, 09 |
| 15 | Cargo por no presentarse: 50–100 % según especialidad, si cancela con menos de 12–24 h | Sí | **Política por especialidad o médico** (porcentaje y horas); el cargo se genera automáticamente al marcar la cita como "no asistió" | 05 |
| 16 | Autoagendamiento web + WhatsApp; no todos los médicos aceptan agenda abierta | Sí | Configuración **por médico y por bloque horario**: abierto / solo recepción / solo referidos / lista de espera | 05 |
| 17 | WhatsApp Business con número dedicado, canal principal | Sí | WhatsApp es el **canal principal** (no el correo). Migrar el número a la **WhatsApp Business Platform (Cloud API)**. ⚠️ El número deja de funcionar en la app normal | 05, 14 |
| 18–19 | Farmacia: público + interna, misma razón social | Confirma | Sin cambios; se deja preparado el multi-emisor por si separan razón social | 07 |
| 20 | Fracciones II y III, quieren libro electrónico | Confirma | RF-CTL-* en **M** dentro de la fase de farmacia. ⚠️ Validar con COFEPRIS/QFB la aceptación del libro electrónico | 07 |
| 21 | ~2,000 SKU, 8–10 proveedores | Confirma | Volumen pequeño | 07 |
| 22–24 | Laboratorio: 5 áreas, Mindray/Roche con middleware del fabricante, 2 laboratorios de referencia | Confirma | Integración con el **middleware existente** (HL7/ASTM) en lugar de conectar cada equipo | 08 |
| 25 | Rayos X + ultrasonido, PACS básico, quieren uno robusto | Sí | **Orthanc + visor OHIF** alojado en México; worklist DICOM; almacenamiento estimado de ~0.3–0.6 TB/año | 06, 14 |
| 26 | 12–15 convenios | Confirma | Convenios en fase 2 (pago posterior permitido) | 09 |
| 27 | Aseguradoras: principalmente reembolso | Sí, simplifica | Para reembolso, el sistema solo arma un **paquete de reembolso** (informe médico + facturas + estudios). El pago directo (2–3 aseguradoras) baja a fase posterior | 09 |
| 28 | Facturama o similar; CONTPAQi/Aspel | Confirma | PAC: Facturama (API multi-emisor). Contabilidad: exportación de XML + layout de pólizas | 09 |
| 29 | Efectivo, transferencia, tarjetas, MSI; terminales Clip y Banorte | Sí | Forma de pago con **meses sin intereses** (plazo + comisión). En el MVP las terminales se registran manualmente (referencia/autorización); integración por API en fase posterior | 09 |
| 30 | Descuentos: recepción ≤ 10 %, gerente de sede ≤ 20 %, dirección > 20 % | Sí | Nuevo rol **Gerente de sede**; umbrales configurables por rol | 02, 09 |
| 31 | Aviso de privacidad y responsable designados | Confirma | — | 12 |
| 32 | Confidencialidad: salud mental, VIH, personal del centro | Confirma | Niveles de confidencialidad en **M**; Psicología restringida por defecto | 02, 03 |
| 33 | Portal: resultados, citas, recetas, facturas; notas solo si el médico autoriza | Sí | Cada nota tiene la marca **"liberar al paciente"** (desactivada por defecto) | 03 |
| 34 | Responsables sanitarios por área | Confirma | Firmas de responsable en reportes de laboratorio y libro de controlados | 07, 08 |

## 4. Nuevos requerimientos derivados

### Frontera / pacientes de EE. UU. (decisión: **sí, inglés y USD**)

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-INT-01 | Idioma preferido del paciente (es/en). WhatsApp, correos, portal y documentos para el paciente (receta, resultados, ticket) en su idioma | M (mensajes y recetas) / S (portal) |
| RF-INT-02 | Interfaz del personal en español; arquitectura i18n completa para activar inglés si se requiere | S |
| RF-INT-03 | Pacientes extranjeros: CURP opcional; identificación alternativa (pasaporte, licencia de EE. UU.); teléfono en formato internacional E.164 (+1); dirección extranjera | M |
| RF-INT-04 | **Multimoneda**: listas de precios en MXN o USD; cobro en MXN, USD o mixto; tipo de cambio del día (configurable, manual o de una fuente como Banxico FIX) guardado en cada pago | M |
| RF-INT-05 | CFDI en MXN o USD con `TipoCambio`; RFC genérico extranjero (XEXX010101000) cuando aplique | M |
| RF-INT-06 | Corte de caja separado por moneda (efectivo MXN y efectivo USD) | M |
| RF-INT-07 | Recibo / *superbill* en inglés para que el paciente de EE. UU. reclame a su seguro (con códigos CIE-10 y CPT si el médico los captura) | S |

### Otros nuevos

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-AGE-16 | Modo de agenda por médico y bloque: abierta / solo recepción / solo referidos / lista de espera | M |
| RF-AGE-17 | Política de no-show por especialidad o médico (horas de anticipación y % de cargo); cargo automático y opción de condonarlo con autorización | M |
| RF-CAJ-13 | Check-in condicionado a pago o anticipo (salvo convenio/aseguradora con autorización) | M |
| RF-CAJ-14 | Umbrales de descuento por rol (10 / 20 / sin límite) con autorizador y motivo | M |
| RF-CAJ-15 | Meses sin intereses: plazo, comisión y terminal (Clip / Banorte) | M |
| RF-FAC-11 | Emisor por cargo: centro o médico externo; factura por emisor desde una misma cuenta | M (modelo) / S (timbrado a nombre del médico) |
| RF-ECE-19 | Marca "liberar al paciente" por nota | M |
| RF-ECE-20 | Paquete de reembolso para aseguradora (PDF combinado) | S |
| RF-FIS-01 | Tasas de impuestos configurables por sede y producto (IVA 0 %, 8 % fronterizo, 16 %, exento) | M |

## 5. Particularidades de Baja California a considerar

- **IVA de la región fronteriza norte (8 %)**: Rosarito, Tijuana y Ensenada están en la región del estímulo fiscal. Si CMP está inscrito, los productos gravados (insumos, algunos servicios) se facturarían al 8 % en lugar del 16 %. Los medicamentos siguen en 0 % y los servicios médicos profesionales suelen estar exentos. ⚠️ **Validar con el contador la inscripción y la vigencia del decreto.** El sistema no fija la tasa en el código: cada sede y cada producto tienen su tasa configurable.
- **Zona horaria `America/Tijuana`**: a diferencia del resto de México, la franja fronteriza **sí cambia de horario** (sigue el calendario de EE. UU.). Recordatorios y agenda deben usar la base de datos IANA y nunca un desfase fijo. Las futuras sedes en otras zonas funcionan igual, porque la zona horaria se define por sede.
- **Turismo médico**: pacientes de EE. UU. que pagan en USD, se comunican en inglés y piden documentos para su seguro. Ya está cubierto con RF-INT-*.

## 6. Decisiones tomadas (resumen)

| ID | Decisión | Alternativa descartada |
|----|----------|------------------------|
| DEC-01 | **Monolito modular NestJS + React + PostgreSQL**, monorepo TypeScript | Microservicios; otros stacks |
| DEC-02 | **Multi-tenant con esquema compartido + `tenant_id` + RLS** desde el día 1 | Una base de datos por cliente (se puede agregar después para clientes grandes) |
| DEC-03 | **Multisede activo** desde el MVP | Agregarlo después |
| DEC-04 | **Portabilidad entre nubes**: Docker, PostgreSQL estándar, almacenamiento con API S3, colas en Redis; sin servicios propietarios en el núcleo. Despliegue **solo en regiones de México** | Atarse a un proveedor antes de decidir |
| DEC-05 | **Multimoneda (MXN/USD) y bilingüe (es/en)** del lado del paciente desde el MVP | Solo MXN y español |
| DEC-06 | **Multi-emisor** de CFDI en el modelo desde el MVP | Un emisor fijo |
| DEC-07 | **Firma**: certificado X.509 por usuario (CA interna; llave protegida en el servidor y desbloqueada con PIN) + SHA-256 + sello de tiempo; e.firma opcional | Firma solo con PIN |
| DEC-08 | WhatsApp como canal principal vía **Cloud API** | SMS como canal principal |
| DEC-09 | Farmacia y laboratorio **siguen en sus sistemas actuales** durante el MVP | Construir todo en 5 meses |
| DEC-10 | Fuera de alcance definitivo: urgencias, hospitalización, quirófano, banco de sangre | — |

## 7. Preguntas que siguen abiertas (no bloquean la arquitectura)

| ID | Pregunta | Para | Afecta |
|----|----------|------|--------|
| P-01 | ¿El sistema debe **timbrar a nombre de los médicos externos** (requiere el CSD de cada uno y su alta en el PAC) o los médicos facturan por fuera y el sistema solo registra el cobro? ¿Quién cobra la consulta del médico externo, la caja del centro o el médico? | Dirección / administración | Fase 2 (el modelo ya lo soporta) |
| P-02 | ¿CMP está inscrito en el **estímulo de IVA fronterizo**? ¿Qué tasa aplica a cada tipo de producto/servicio? | Contador | Configuración de impuestos |
| P-03 | ¿Aceptan una **CA interna** con sello de tiempo como "firma simple con certificado"? ¿Sello por documento o por lote diario (el lote es más barato)? Costo con el PSC elegido | Jurídico | Implementación de firma |
| P-04 | ¿Fuente del tipo de cambio USD (Banxico FIX, banco, manual diario)? ¿Precios en USD fijos o convertidos desde MXN? | Administración | Caja |
| P-05 | ¿El cobro de no-show se realiza al siguiente pago del paciente, con tarjeta guardada o con un anticipo retenido? | Dirección | Caja / agenda |
| P-06 | ¿Presupuesto para las fases posteriores al MVP (portal, farmacia, laboratorio, imagen)? | Dirección | Roadmap |
| P-07 | ¿El número de WhatsApp actual se puede migrar a la Cloud API? (Deja de usarse en la app normal; las conversaciones del equipo pasarían a una bandeja compartida) | Dirección / recepción | Notificaciones |
| P-08 | ¿Qué sede será la piloto del MVP? | Dirección | Despliegue |
| P-09 | ¿El PACS del fabricante permite reenviar estudios (DICOM C-STORE) a otro PACS? | Imagenología / fabricante | Fase de imagen |
| P-11 | Neon y Upstash no tienen región en México. ¿Autoriza CMP por escrito que la BD y Redis de **producción** residan en EE. UU. (con aviso de privacidad y contratos de encargado), o la producción va en una región de México? (ADR-010 §4) | Dirección / jurídico | Infraestructura de producción |
| P-10 | ¿Formato de exportación de resultados de laboratorio de los últimos 3 años (Excel del analizador, middleware)? | Laboratorio | Migración |
