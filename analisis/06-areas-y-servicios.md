# 06 · Áreas y servicios

## 1. Estructura organizacional

```
Organización (razón social)
 └── Sede / sucursal
      └── Área / departamento (Consulta externa, Urgencias, Laboratorio, Imagen, Farmacia, Hospitalización, Quirófano, Administración)
           └── Ubicación / recurso (Consultorio 101, Cama 3, Sala de rayos X, Cubículo de toma 2)
```

Cada **área** tiene: responsable, horario, centro de costos (para reportes de rentabilidad), personal asignado y, si aplica, almacén propio.

## 2. Catálogo de servicios

Un **servicio** es cualquier cosa que se presta y se cobra:

| Tipo | Ejemplos |
|------|----------|
| Consulta | Medicina general, especialidad primera vez, subsecuente |
| Procedimiento | Curación, sutura, aplicación de inyección, retiro de puntos, electrocardiograma, papanicolaou |
| Estudio de laboratorio | Biometría hemática, química sanguínea, perfil tiroideo |
| Estudio de imagen | Rayos X tórax, ultrasonido abdominal, tomografía, mastografía |
| Hospitalización | Día cama, uso de quirófano por hora, honorarios |
| Paquete | Check-up ejecutivo, control prenatal, paquete de parto |
| Producto | Medicamentos e insumos (vienen del inventario) |

Cada servicio tiene: clave interna, **clave SAT de producto/servicio** y unidad, precio por lista de precios, IVA (servicios médicos generalmente exentos ⚠️ validar con contador), área que lo presta, duración, preparación requerida, si es agendable.

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-SRV-01 | Catálogo de servicios con claves SAT, impuestos y área | M |
| RF-SRV-02 | **Listas de precios** múltiples (público general, convenio X, aseguradora Y, empleados) | M |
| RF-SRV-03 | Paquetes con componentes (servicios + productos) y precio especial | S |
| RF-SRV-04 | Historial de cambios de precios | S |
| RF-SRV-05 | Insumos asociados a un servicio (consumo automático de inventario al realizarlo) | S |

## 3. Consulta externa

Cubierta por los módulos de agenda (05) y expediente (03).

> **v0.2:** CMP es ambulatorio, **sin urgencias, hospitalización ni quirófano**. Las secciones 4, 5 y 6 quedan como referencia para otros clientes del futuro SaaS y su prioridad pasa a **W** para este proyecto.

## 4. Urgencias (si aplica)

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-URG-01 | Registro rápido de paciente (incluso sin identificar) | S |
| RF-URG-02 | **Triage** con escala estándar (Manchester o ESI) y código de color, con tiempos objetivo | S |
| RF-URG-03 | Tablero de urgencias: pacientes, prioridad, tiempo de espera, médico asignado, cubículo | S |
| RF-URG-04 | Nota de urgencias, órdenes, medicamentos aplicados | S |
| RF-URG-05 | Destino: alta, hospitalización, traslado, defunción | S |
| RF-URG-06 | Registro de casos médico-legales (aviso al Ministerio Público) | C |

## 5. Hospitalización / internamiento (tipo C)

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-HOS-01 | **ADT**: admisión, asignación de cama, traslados entre camas/áreas, alta | C |
| RF-HOS-02 | Mapa de camas en tiempo real (libre, ocupada, en limpieza, bloqueada) | C |
| RF-HOS-03 | Indicaciones médicas y hoja de enfermería (signos por turno, medicamentos aplicados con hora, balance de líquidos) | C |
| RF-HOS-04 | Cuenta hospitalaria acumulada en tiempo real (día cama, insumos, medicamentos, estudios, honorarios) | C |
| RF-HOS-05 | Solicitud de medicamentos de piso a farmacia (dosis unitaria) | C |
| RF-HOS-06 | Nota de egreso y alta administrativa (no se da alta sin cuenta liquidada o garantizada) | C |

## 6. Quirófano / procedimientos (tipo C)

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-QX-01 | Programación de cirugías (sala, cirujano, anestesiólogo, equipo, insumos) | C |
| RF-QX-02 | Lista de verificación de cirugía segura (OMS) | C |
| RF-QX-03 | Nota pre-operatoria, pre-anestésica, post-operatoria, hoja de anestesia | C |
| RF-QX-04 | Consumo de insumos y material de osteosíntesis por cirugía | C |

## 7. Imagenología (radiología / ultrasonido)

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-IMG-01 | Órdenes de imagen desde la consulta o mostrador | S |
| RF-IMG-02 | Agenda de equipos (rayos X, ultrasonido, tomógrafo) | S |
| RF-IMG-03 | Lista de trabajo del técnico | S |
| RF-IMG-04 | Captura de reporte con plantillas por estudio y firma del radiólogo | S |
| RF-IMG-05 | **Integración con PACS** (almacenamiento de imágenes DICOM) mediante *modality worklist* y visor web | C |
| RF-IMG-06 | Entrega de reporte e imágenes al paciente (portal / enlace / CD) | S |

⚠️ Un PACS es un sistema especializado; se recomienda **integrar** uno existente en lugar de construirlo.

**v0.2:** CMP tiene rayos X digital y ultrasonido (25–35 estudios/día) con un PACS básico del fabricante y quiere uno más robusto. Propuesta: **Orthanc + visor OHIF** alojados en la misma región de México, recibiendo los estudios desde las modalidades o reenviados desde el PACS actual (pregunta P-09). Almacenamiento estimado: 0.3–0.6 TB/año.

## 8. Otras áreas posibles (según el centro)

- **Odontología**: odontograma, plan de tratamiento por pieza, presupuestos.
- **Rehabilitación / fisioterapia**: sesiones recurrentes, planes de terapia.
- **Nutrición**: planes alimenticios, composición corporal.
- **Psicología / salud mental**: notas con confidencialidad reforzada.
- **Vacunación**: esquemas, cartilla, lotes de biológicos, cadena de frío.
- **Ambulancias**: despacho y bitácora de servicios.
- **Banco de sangre**: fuera de alcance (altamente regulado, NOM-253).
