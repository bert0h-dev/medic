# 08 · Laboratorio clínico (LIS)

📜 Referencia: **NOM-007-SSA3-2011** (organización y funcionamiento de laboratorios clínicos). Los resultados deben ser liberados por el responsable sanitario o personal autorizado, con trazabilidad completa de la muestra.

## 1. Flujo general

```
Orden (consulta / mostrador / médico externo / convenio)
   │
   ▼
Recepción: registro, cobro o autorización, indicaciones (ayuno)
   │
   ▼
Toma de muestra ── etiqueta con código de barras por tubo (tipo de tubo según estudio)
   │
   ▼
Recepción en área técnica (verificación, rechazo con motivo: hemolizada, insuficiente, mal etiquetada)
   │
   ├──► Proceso interno (manual o equipo automatizado vía interfaz)
   └──► Envío a laboratorio de referencia (maquila) ── recepción del resultado
   │
   ▼
Captura de resultados ── validación técnica ── validación clínica/liberación (firma)
   │
   ▼
Entrega: portal paciente / correo / WhatsApp / impresión / expediente del médico
```

## 2. Catálogo de estudios

| Dato | Detalle |
|------|---------|
| Estudio | Nombre, clave, sinónimos (para búsqueda: "BH", "biometría"), código **LOINC** (recomendado para interoperabilidad) |
| Perfiles | Agrupación de estudios (Química sanguínea de 6 elementos, perfil tiroideo, perfil lipídico) |
| Parámetros / analitos | Nombre, unidad, tipo de resultado (numérico, texto, lista de opciones, texto largo, imagen), decimales |
| **Valores de referencia** | Por sexo, rango de edad, embarazo; con límites de **valores críticos / pánico** |
| Muestra | Tipo (sangre total, suero, orina, heces, exudado), contenedor/tubo, volumen, condiciones |
| Preparación | Ayuno, horario, suspensión de medicamentos |
| Tiempo de entrega | Mismo día, 24 h, 3 días… |
| Método y equipo | Método analítico; equipo que lo procesa |
| Proveedor | Interno o laboratorio de referencia |
| Precio | Por lista de precios |

## 3. Requerimientos

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-LAB-01 | Órdenes desde la consulta (médico) con autocompletado de estudios/perfiles y diagnóstico de justificación | M |
| RF-LAB-02 | Órdenes desde mostrador (sin consulta) y desde médicos externos | M |
| RF-LAB-03 | Cálculo automático de tubos/muestras necesarias por orden (consolidar estudios en el mismo tubo) | S |
| RF-LAB-04 | **Etiquetas con código de barras** por muestra (impresora térmica) | M |
| RF-LAB-05 | Registro de toma: quién, cuándo, dónde; toma a domicilio | M |
| RF-LAB-06 | Rechazo de muestras con motivo y solicitud de nueva toma | S |
| RF-LAB-07 | Listas de trabajo por área técnica (hematología, química, inmunología, uroanálisis, microbiología) | M |
| RF-LAB-08 | Captura de resultados con validación de rango y marcadores H/L/crítico | M |
| RF-LAB-09 | Fórmulas para parámetros calculados (LDL Friedewald, índice aterogénico, depuración de creatinina, TFG) | S |
| RF-LAB-10 | Comparativo contra resultado anterior del paciente (delta check) | S |
| RF-LAB-11 | Validación técnica y **liberación** con firma del responsable; resultados liberados son inmutables (corrección = nueva versión con motivo) | M |
| RF-LAB-12 | **Alerta de valores críticos**: notificación inmediata al médico tratante con registro de quién recibió el aviso | M |
| RF-LAB-13 | Formato de reporte de resultados personalizable (logo, responsable sanitario, firma, QR de verificación de autenticidad) | M |
| RF-LAB-14 | Entrega de resultados en portal / WhatsApp / correo con PDF protegido | M |
| RF-LAB-15 | Resultados parciales (liberar lo que ya está mientras faltan otros estudios) | S |
| RF-LAB-16 | Microbiología: cultivo, identificación, **antibiograma** | S |
| RF-LAB-17 | **Interfaz con analizadores** (ASTM / HL7 v2) para recibir resultados automáticamente, unidireccional o bidireccional | C (fase 2) |
| RF-LAB-18 | Gestión de laboratorios de referencia: envío de muestras (manifiesto), recepción de resultados (PDF o captura), costos | S |
| RF-LAB-19 | Control de calidad interno: registro de controles, gráficas de **Levey-Jennings**, reglas de **Westgard** | C |
| RF-LAB-20 | Inventario de reactivos ligado al consumo por prueba | C |
| RF-LAB-21 | Mantenimiento y calibración de equipos (bitácora) | C |
| RF-LAB-22 | Tiempos de respuesta (TAT) por estudio y por etapa | S |
| RF-LAB-23 | Restricción de entrega de ciertos resultados (VIH, pruebas genéticas) hasta que el médico informe | S |

## 3.1 Contexto CMP (v0.2)

- Áreas: hematología, química clínica, inmunología básica, orina y coproparasitoscópico, microbiología limitada. 70–90 estudios/día.
- Analizadores **Mindray / Roche** con middleware básico del fabricante, sin integración con el expediente → la integración será **con ese middleware**, no con cada equipo (RF-LAB-17).
- 2 laboratorios de referencia (uno local y uno nacional) → RF-LAB-18 confirmado.
- Migrar **3 años de resultados** (hoy en el software del analizador y hojas de cálculo) → requiere mapear analitos y unidades (pregunta P-10).
- Fase 4 del roadmap; mientras tanto sigue operando el sistema actual.

## 4. Interoperabilidad recomendada

- **Códigos LOINC** en los analitos → facilita intercambio con otros sistemas y aseguradoras.
- **HL7 v2 (ORM/ORU)** o **ASTM E1394** para equipos de laboratorio, normalmente a través de un **middleware** (muchos proveedores de equipos lo incluyen en comodato).
- **HL7 FHIR** (`ServiceRequest`, `Specimen`, `Observation`, `DiagnosticReport`) para exponer resultados a apps externas.

## 5. Ideas 💡

- **Toma a domicilio** con app para el flebotomista (ruta, checklist, firma del paciente, geolocalización).
- **Check-up en línea**: el paciente compra un paquete de estudios desde el portal, paga y agenda su toma.
- **Gráfica histórica** de cada analito en el portal del paciente.
- **QR de verificación** en el reporte para que cualquiera (aseguradora, empresa) valide su autenticidad.
- **Interpretación en lenguaje simple** para el paciente (con aviso de que no sustituye la consulta).
