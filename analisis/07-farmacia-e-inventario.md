# 07 · Farmacia e inventario

## 1. Alcance del módulo

La farmacia de un centro médico cumple tres funciones distintas que el sistema debe separar:

1. **Farmacia de mostrador (venta al público)**: surte recetas internas y externas, vende productos OTC.
2. **Farmacia interna / dispensación**: surte medicamentos e insumos para consultorios, urgencias, hospitalización y procedimientos (con cargo a la cuenta del paciente).
3. **Almacén general**: insumos médicos, material de curación, reactivos de laboratorio, papelería, limpieza.

Todo comparte el mismo **motor de inventario** (productos, almacenes, lotes, movimientos).

## 2. Catálogo de productos

| Dato | Detalle |
|------|---------|
| Identificación | Clave interna, **código de barras (EAN)**, nombre comercial, **sustancia activa (DCI)**, presentación, concentración, forma farmacéutica, laboratorio fabricante |
| Clasificación regulatoria 📜 | **Fracción de la Ley General de Salud (art. 226)**: I (estupefacientes), II y III (psicotrópicos), IV (con receta, retenible o no), V–VI (venta libre en farmacia / sin receta). Antibióticos: receta retenida y registro. |
| Registro sanitario | Número de registro COFEPRIS |
| Clave del Compendio Nacional de Insumos | Si aplica para convenios con instituciones públicas |
| Inventario | Unidad de compra vs. unidad de venta (caja vs. tableta), factor de conversión, mínimo, máximo, punto de reorden |
| Precio | Costo promedio, precio de venta por lista, IVA (medicamentos tasa 0 %, insumos 16 % ⚠️ validar) |
| Fiscal | Clave SAT producto/servicio, unidad SAT |
| Conservación | Requiere refrigeración (cadena de frío), fotosensible |
| Equivalencias | Genéricos intercambiables y alternativas |

## 3. Requerimientos

### Inventario

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-INV-01 | Múltiples almacenes por sede (farmacia, almacén general, urgencias, laboratorio, carros rojos) | M |
| RF-INV-02 | Control por **lote y fecha de caducidad** obligatorio para medicamentos | M |
| RF-INV-03 | Salida por **FEFO** (primero en caducar, primero en salir) sugerida automáticamente | M |
| RF-INV-04 | Kárdex por producto: todos los movimientos con usuario, fecha, motivo y documento origen | M |
| RF-INV-05 | Tipos de movimiento: entrada por compra, salida por venta, dispensación a paciente, consumo interno, traspaso entre almacenes, ajuste, merma, caducidad, devolución a proveedor, devolución de paciente | M |
| RF-INV-06 | Alertas: stock bajo mínimo, productos próximos a caducar (90/60/30 días), caducados | M |
| RF-INV-07 | Inventario físico / conteo cíclico con captura por lector o móvil y ajuste autorizado | S |
| RF-INV-08 | Valuación de inventario (costo promedio) | S |
| RF-INV-09 | Botiquines / stocks de piso con reposición | S |
| RF-INV-10 | Registro de temperatura de refrigeradores (manual o por sensor IoT) | C |

### Compras y proveedores

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-COM-01 | Catálogo de proveedores con productos y precios pactados | S |
| RF-COM-02 | Sugerencia de compra según mínimos/máximos y consumo histórico | S |
| RF-COM-03 | Requisición → orden de compra → autorización → recepción (parcial) → factura | S |
| RF-COM-04 | Recepción de mercancía con captura de lote/caducidad y cotejo contra la OC | M |
| RF-COM-05 | Carga de la factura XML del proveedor para alimentar la entrada | C |
| RF-COM-06 | Cuentas por pagar a proveedores | W (contabilidad externa) / C |

### Recetas y dispensación

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-FAR-01 | Recepción de **receta electrónica interna** (por folio/QR): la farmacia ve lo recetado y surte | M |
| RF-FAR-02 | Surtido total o parcial; registro de lo pendiente | M |
| RF-FAR-03 | Sustitución por genérico intercambiable con registro | S |
| RF-FAR-04 | Captura de **receta externa** (médico externo: nombre, cédula, fecha) para medicamentos que la requieren | M |
| RF-FAR-05 | Bloqueo de venta de antibióticos y fracciones I–IV sin receta registrada | M |
| RF-FAR-06 | Venta de mostrador (punto de venta) con lector de código de barras | M |
| RF-FAR-07 | Cargo a la cuenta del paciente hospitalizado / urgencias en lugar de cobro directo | S (tipo C) |
| RF-FAR-08 | Devoluciones con reintegro a inventario (solo si el producto es apto) | S |
| RF-FAR-09 | Verificación de alergias e interacciones al surtir | C |
| RF-FAR-10 | Etiqueta con indicaciones de uso para el paciente | C |

### Medicamentos controlados 📜

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-CTL-01 | **Libro de control electrónico** de estupefacientes y psicotrópicos (entradas, salidas, saldo por producto) | M (si los manejan) |
| RF-CTL-02 | Captura del folio de **receta especial** (código de barras COFEPRIS) para fracción I | M (si aplica) |
| RF-CTL-03 | Retención y archivo digital (escaneo) de recetas de controlados y antibióticos | M |
| RF-CTL-04 | Almacén de controlados con acceso restringido y doble verificación | S |
| RF-CTL-05 | Reporte de antibióticos dispensados conforme a lineamientos COFEPRIS | S |
| RF-CTL-06 | Firma del responsable sanitario en los registros | M |

**v0.2:** CMP maneja **fracciones II y III** (no la I), lleva libro físico y quiere migrar a **libro electrónico validado**. La farmacia vende al público y surte recetas internas, con la misma razón social que la clínica; ~2,000 SKU y 8–10 proveedores principales. Fase 3 del roadmap; mientras tanto sigue operando con su punto de venta actual.

⚠️ Validar con el responsable sanitario si el **libro electrónico** es aceptado por su verificación sanitaria o si se mantiene libro físico autorizado con el sistema como apoyo.

## 4. Flujo de receta interna

```
Médico firma receta en consulta
     │ (folio único + QR)
     ▼
Paciente llega a farmacia ── escanea QR ──► Farmacia ve receta, existencias y precio
     │
     ▼
Sugerencia de lote (FEFO) → surtido total / parcial → cobro (o cargo a cuenta)
     │
     ▼
Receta marcada como surtida (no puede volver a surtirse salvo resurtibles)
     │
     ▼
Expediente del paciente refleja lo realmente surtido
```

## 5. Ideas 💡

- **Recordatorio de resurtido** para pacientes crónicos (WhatsApp cuando su tratamiento está por terminarse).
- **Pedido por WhatsApp** con entrega a domicilio o recoger en farmacia.
- **Análisis ABC** de inventario y detección de productos sin movimiento.
- **Transferencia automática** entre sucursales cuando una tiene sobrestock y otra faltante.
- **Kits / paquetes** de insumos por procedimiento (kit de sutura, kit de parto).
