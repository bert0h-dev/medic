# 10 · Reportes e indicadores

## 1. Tableros (dashboards)

### Dirección general (diario)
- Ingresos del día / semana / mes vs. meta y vs. periodo anterior, por área y por forma de pago.
- Número de consultas, estudios de laboratorio, estudios de imagen, recetas surtidas.
- Ocupación de agenda y consultorios.
- Pacientes nuevos vs. recurrentes.
- Cuentas por cobrar (aseguradoras, empresas).
- Alertas: inventario crítico, caducidades, cortes con diferencia.

### Dirección médica
- Diagnósticos más frecuentes (CIE-10), por periodo y médico.
- Expedientes incompletos o notas sin firmar.
- Valores críticos reportados y tiempo de notificación.
- Tiempos de espera y de atención.
- Accesos de emergencia ("romper el cristal") realizados.

### Médico
- Mis citas, pacientes atendidos, no-shows.
- Mis ingresos / honorarios del periodo.
- Resultados pendientes de revisar.

### Operativos
- **Recepción**: flujo del día, tiempos de espera.
- **Farmacia**: ventas, productos más vendidos, stock bajo, próximos a caducar, rotación.
- **Laboratorio**: órdenes por estado, TAT, muestras rechazadas, estudios maquilados y su costo.
- **Caja**: cortes, descuentos otorgados (por usuario), cancelaciones.

## 2. Catálogo de reportes

| ID | Reporte | Área | Prioridad |
|----|---------|------|:---------:|
| RPT-01 | Ingresos por periodo / área / servicio / médico / forma de pago | Admin | M |
| RPT-02 | Corte de caja detallado | Caja | M |
| RPT-03 | Citas por estado, médico y origen | Recepción | M |
| RPT-04 | Productividad por médico (consultas, procedimientos, ingresos) | Dirección | M |
| RPT-05 | Existencias valorizadas por almacén | Farmacia | M |
| RPT-06 | Kárdex por producto | Farmacia | M |
| RPT-07 | Productos por caducar / caducados | Farmacia | M |
| RPT-08 | Libro de control de medicamentos controlados | Farmacia | M (si aplica) |
| RPT-09 | Antibióticos dispensados | Farmacia | S |
| RPT-10 | Estudios de laboratorio por periodo / estado / TAT | Laboratorio | M |
| RPT-11 | Morbilidad (diagnósticos CIE-10 por edad y sexo) | Dir. médica | S |
| RPT-12 | Liquidación de honorarios médicos | Admin | S |
| RPT-13 | Estado de cuenta por empresa / aseguradora | Admin | S |
| RPT-14 | Descuentos y cancelaciones autorizadas | Auditoría | M |
| RPT-15 | Bitácora de accesos a expedientes | Auditoría | M |
| RPT-16 | Pacientes nuevos por canal de adquisición | Marketing | C |
| RPT-17 | Retención de pacientes (cohortes) | Dirección | C |
| RPT-18 | Rentabilidad por área (ingresos – costo de insumos – honorarios) | Dirección | C |

## 3. Reportes regulatorios / epidemiológicos 📜

- **Enfermedades de notificación obligatoria** (SINAVE / NOM-017-SSA2-2012): alerta cuando se registra un diagnóstico CIE-10 de notificación inmediata o semanal (ej. dengue, sarampión, tuberculosis). ⚠️ Validar si al centro le aplica la notificación directa.
- **Informes a COFEPRIS** de medicamentos controlados y antibióticos.
- **Reportes estadísticos** de servicios (si el centro reporta a la Secretaría de Salud estatal).

## 4. Requerimientos técnicos de reportes

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-RPT-01 | Filtros por fecha, sede, área, médico, servicio | M |
| RF-RPT-02 | Exportación a Excel/CSV y PDF | M |
| RF-RPT-03 | Reportes programados enviados por correo (ej. resumen diario a dirección a las 8 pm) | S |
| RF-RPT-04 | Gráficas interactivas en tableros | S |
| RF-RPT-05 | Los reportes pesados no deben afectar la operación (réplica de lectura o vistas materializadas) | S |
| RF-RPT-06 | Constructor de reportes ad-hoc / conexión a herramienta BI (Metabase, Power BI) | C |
