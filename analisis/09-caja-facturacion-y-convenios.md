# 09 · Caja, facturación y convenios

## 1. Principio rector

> **Todo servicio prestado genera un cargo automáticamente.** La caja no "inventa" cobros: cobra los cargos pendientes que generaron la consulta, el laboratorio, la farmacia o la hospitalización. Así se eliminan las fugas de ingreso.

## 2. Conceptos

- **Cargo**: servicio o producto prestado a un paciente, con precio según su lista de precios.
- **Cuenta del paciente**: conjunto de cargos abiertos (ambulatoria: se cierra el mismo día; hospitalaria: se acumula).
- **Pago**: abono a una cuenta, con una o varias formas de pago.
- **Responsable de pago**: paciente, aseguradora, empresa con convenio, o combinación (coaseguro / deducible).
- **Corte de caja**: cierre de turno de un cajero.

## 3. Requerimientos de caja

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-CAJ-01 | Ver cargos pendientes del paciente (de todas las áreas) y cobrarlos en una sola transacción | M |
| RF-CAJ-02 | Formas de pago: efectivo (MXN y USD), tarjeta débito/crédito (incluidos **meses sin intereses**), transferencia, vales, **pagos mixtos** | M |
| RF-CAJ-03 | Integración con terminal bancaria (**Clip** y **Banorte**). MVP: captura manual de la referencia/autorización | C (integración) |
| RF-CAJ-04 | Anticipos y depósitos aplicables a cargos futuros *(v0.2: el cliente cobra antes de la consulta)* | M |
| RF-CAJ-05 | Descuentos con motivo y **autorización** por rol: recepción ≤ 10 %, gerente de sede ≤ 20 %, dirección médica / administración > 20 % (configurable) | M |
| RF-CAJ-06 | Cancelaciones y devoluciones con autorización y motivo | M |
| RF-CAJ-07 | Ticket / recibo de pago | M |
| RF-CAJ-08 | **Apertura y corte de caja** por turno: fondo inicial, cobros por forma de pago, retiros parciales, diferencias | M |
| RF-CAJ-09 | Múltiples cajas (recepción, farmacia, laboratorio) | M |
| RF-CAJ-10 | Cuentas por cobrar: saldos pendientes de pacientes, aseguradoras y empresas | S |
| RF-CAJ-11 | Pago en línea (portal / liga de pago por WhatsApp) con pasarela (Stripe, Mercado Pago, Openpay, Conekta, Clip) | C |
| RF-CAJ-12 | Planes de pago / parcialidades para procedimientos | C |
| RF-CAJ-13 | **Multimoneda**: cobro en MXN, USD o mixto con tipo de cambio guardado en cada pago; corte separado por moneda *(v0.2)* | M |
| RF-CAJ-14 | Cargo automático por no-show según la política del médico/especialidad | M |

## 4. Facturación electrónica (CFDI 4.0) 📜

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-FAC-01 | Emisión de CFDI de ingreso vía **PAC** (Facturama, SW Sapien, Finkok, etc.) | M |
| RF-FAC-02 | Validación de datos fiscales del receptor (RFC, nombre, régimen, CP) conforme a CFDI 4.0 | M |
| RF-FAC-03 | **Factura global** diaria/mensual a público en general de los tickets no facturados | M |
| RF-FAC-04 | Autofacturación por el paciente desde portal con folio del ticket | S |
| RF-FAC-05 | Cancelación de CFDI con motivo SAT y sustitución | M |
| RF-FAC-06 | CFDI de egreso (notas de crédito) y complemento de pago (PPD) para aseguradoras/empresas | S |
| RF-FAC-07 | Envío automático del PDF y XML al correo del paciente | M |
| RF-FAC-08 | Facturación a nombre del **médico** externo (honorarios), multi-emisor. *v0.2: los médicos externos facturan a su nombre la mayoría de las veces* | M (modelo: emisor por cargo) / S (timbrado vía PAC, fase 2, ver P-01) |
| RF-FAC-09 | Varias razones sociales emisoras (la farmacia hoy es la misma razón social, pero podría separarse) | S |
| RF-FAC-12 | CFDI en USD con tipo de cambio; RFC genérico extranjero para pacientes de EE. UU. | M |
| RF-FAC-13 | Tasas de impuestos configurables por sede y producto, incluido el **IVA del 8 % de la región fronteriza norte** (ver P-02) | M |
| RF-FAC-10 | Exportación para contabilidad (pólizas, XML) | S |

📜 Los **honorarios médicos** son deducibles personales para el paciente en México cuando se pagan por medios electrónicos y se facturan correctamente; esto es un argumento de valor para pacientes.

⚠️ Validar con el contador: tasas de IVA por tipo de servicio/producto (incluido el estímulo fronterizo del 8 % en Rosarito/Tijuana), esquema multiempresa, retenciones a médicos por honorarios.

**v0.2:** PAC Facturama (o similar) y contabilidad en CONTPAQi / Aspel → exportación de XML y layout de pólizas.

## 5. Convenios empresariales

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-CNV-01 | Alta de empresas con convenio: lista de precios, servicios cubiertos, % de cobertura, copago | S |
| RF-CNV-02 | Padrón de empleados/beneficiarios elegibles (carga por Excel) | S |
| RF-CNV-03 | Validación de elegibilidad en check-in | S |
| RF-CNV-04 | Estado de cuenta mensual por empresa y facturación consolidada | S |
| RF-CNV-05 | Exámenes médicos de ingreso / periódicos (medicina del trabajo) con dictamen | C |
| RF-CNV-06 | Portal para la empresa: consumo de sus empleados (sin datos clínicos sensibles) | C |

## 6. Aseguradoras

> **v0.2:** CMP trabaja principalmente por **reembolso**: el paciente paga y reclama a su aseguradora. Por eso la prioridad es generar un **paquete de reembolso** (informe médico + facturas + estudios en un PDF) y, para pacientes de EE. UU., un *superbill* en inglés. El pago directo (2–3 aseguradoras) queda para una fase posterior.

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-ASG-01 | Catálogo de aseguradoras con tabuladores | C |
| RF-ASG-02 | Registro de póliza del paciente, deducible, coaseguro, vigencia | C |
| RF-ASG-03 | Solicitud y seguimiento de **carta de autorización** / pase médico | C |
| RF-ASG-04 | División de la cuenta: parte aseguradora vs. parte paciente | C |
| RF-ASG-05 | Integración de expediente de reclamación (informe médico, facturas, estudios) | C |

## 7. Paquetes, membresías y promociones 💡

- **Paquetes** prepagados (check-up, control prenatal) con consumo progresivo.
- **Membresías / planes de salud** con cuota mensual (consultas ilimitadas de medicina general, descuentos en laboratorio).
- **Cupones y promociones** con vigencia.
- **Programa de lealtad / monedero electrónico** en farmacia.

## 8. Honorarios médicos (liga con módulo 04)

Al cobrar una consulta de médico externo, el sistema calcula la distribución: % para el médico, % para el centro, retenciones. Esto alimenta la **liquidación periódica** del médico.
