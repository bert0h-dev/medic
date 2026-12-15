# 03 · Pacientes y expediente clínico electrónico (ECE)

Este es el corazón del sistema. Todo lo demás (citas, farmacia, laboratorio, caja) gira en torno al paciente y su expediente.

## 1. Registro de pacientes

### Datos a capturar

| Grupo | Campos | Obligatorio |
|-------|--------|:-----------:|
| Identificación | Nombre(s), primer apellido, segundo apellido, fecha de nacimiento, sexo, género (opcional), CURP (opcional para extranjeros), pasaporte / identificación extranjera | Nombre, apellido, fecha nac., sexo |
| Preferencias *(v0.2)* | **Idioma preferido (es/en)**, moneda preferida, canal (WhatsApp/correo) | Idioma |
| Identificador interno | **Número de expediente** único y permanente (autogenerado) | Sí |
| Contacto | Teléfono celular, teléfono fijo, correo, dirección (CP, colonia, municipio, estado) | Celular |
| Datos sociodemográficos | Estado civil, ocupación, escolaridad, religión (opcional), lengua indígena, nacionalidad | No (algunos los pide la NOM) |
| Responsable / tutor | Nombre, parentesco, teléfono (obligatorio en menores) | En menores |
| Contacto de emergencia | Nombre, parentesco, teléfono | Recomendado |
| Datos clínicos rápidos | Tipo de sangre, alergias, enfermedades crónicas | Recomendado |
| Financiamiento | Particular / aseguradora (póliza, vigencia) / convenio empresa | Sí |
| Facturación | RFC, razón social, régimen fiscal, CP fiscal, uso de CFDI | Al facturar |
| Consentimientos | Aviso de privacidad aceptado (fecha, versión), consentimiento de comunicaciones | Aviso: sí |
| Foto | Fotografía del paciente (identificación visual, evita errores) | No |

### Requerimientos

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-PAC-01 | Alta rápida (datos mínimos) desde recepción o agenda, completable después | M |
| RF-PAC-02 | **Detección de duplicados** al registrar (CURP, nombre + fecha de nacimiento, teléfono) con sugerencias | M |
| RF-PAC-03 | **Fusión de expedientes duplicados** con bitácora (solo admin/director médico) | S |
| RF-PAC-04 | Búsqueda rápida por nombre, expediente, CURP, teléfono (tolerante a acentos y errores) | M |
| RF-PAC-05 | Validación de formato de CURP y RFC; cálculo automático de edad | M |
| RF-PAC-06 | Registro de aceptación del aviso de privacidad (firma en tableta o casilla digital) | M |
| RF-PAC-07 | Pacientes relacionados (familia): madre-hijo, titular-dependiente de póliza | S |
| RF-PAC-08 | Captura de documentos: INE, póliza, credencial de empresa (foto/escaneo) | S |
| RF-PAC-09 | Banderas visibles: **alergias**, paciente de riesgo, embarazo, VIP/confidencial, adeudos | M |
| RF-PAC-10 | Pre-registro por el propio paciente desde portal / enlace antes de su cita | S |
| RF-PAC-11 | Credencial / brazalete con código QR o de barras del expediente | C |
| RF-PAC-12 | Paciente "desconocido" en urgencias (alta con identificador temporal, fusión posterior) | S (tipo C) |

## 2. Expediente clínico electrónico

📜 La **NOM-004-SSA3-2012** define el contenido mínimo del expediente clínico y la **NOM-024-SSA3-2012** los requisitos de los sistemas de registro electrónico para la salud. El expediente debe conservarse **mínimo 5 años** desde el último acto médico.

### Componentes del expediente

| Componente | Contenido | Quién lo genera |
|------------|-----------|-----------------|
| **Historia clínica** | Interrogatorio: ficha de identificación, antecedentes heredofamiliares, personales patológicos y no patológicos, gineco-obstétricos, padecimiento actual, interrogatorio por aparatos y sistemas; exploración física; resultados previos; diagnósticos; plan | Médico (primera vez) |
| **Nota de evolución** (SOAP) | Subjetivo, Objetivo (signos vitales, exploración), Análisis (diagnóstico), Plan (tratamiento, pronóstico) | Médico (cada consulta) |
| **Nota de interconsulta** | Solicitud y respuesta del especialista | Médico |
| **Nota de referencia / traslado** | Envío a otra unidad | Médico |
| **Nota de urgencias** | Motivo, triage, signos vitales, diagnóstico, destino | Médico de urgencias |
| **Notas de hospitalización** | Ingreso, evolución, pre y post-operatoria, egreso | Médico (tipo C) |
| **Hoja de enfermería** | Signos vitales, medicamentos aplicados, observaciones, balance de líquidos | Enfermería |
| **Signos vitales y somatometría** | TA, FC, FR, temperatura, SatO₂, peso, talla, IMC, glucosa capilar, perímetros | Enfermería / médico |
| **Diagnósticos** | Codificados en **CIE-10** (preparado para CIE-11) | Médico |
| **Procedimientos** | Codificados en CIE-9-MC | Médico |
| **Recetas** | Medicamento, dosis, vía, frecuencia, duración | Médico |
| **Órdenes y resultados** | Laboratorio, imagen, con resultados integrados | Médico / auxiliares |
| **Consentimientos informados** | Procedimientos, cirugías, anestesia, uso de datos | Médico + paciente (firma) |
| **Documentos externos** | Estudios de otras instituciones, escaneados | Cualquiera autorizado |
| **Lista de problemas** | Problemas activos/resueltos | Médico |
| **Medicamentos activos** | Tratamientos vigentes | Calculado desde recetas + conciliación |
| **Alergias e intolerancias** | Sustancia, reacción, severidad | Cualquier clínico |
| **Vacunación** | Esquema, lote, fecha | Enfermería |
| **Carta de egreso / resumen clínico** | Resumen para el paciente | Médico |

### Requerimientos

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-ECE-01 | Vista de expediente tipo **línea de tiempo** con todos los eventos (consultas, estudios, recetas, urgencias) | M |
| RF-ECE-02 | **Resumen del paciente** al abrir: alergias, diagnósticos activos, medicamentos actuales, últimos signos, últimos resultados | M |
| RF-ECE-03 | Historia clínica estructurada (campos + texto libre) conforme a NOM-004 | M |
| RF-ECE-04 | Nota de evolución en formato SOAP con signos vitales precargados del triage | M |
| RF-ECE-05 | Buscador de diagnósticos CIE-10 por código o texto, con favoritos por médico | M |
| RF-ECE-06 | **Plantillas** de notas por especialidad y por padecimiento (configurables por médico) | M |
| RF-ECE-07 | Firma electrónica de notas; una vez firmadas son **inmutables** (solo addendum) | M |
| RF-ECE-08 | Notas de pasantes (medicina y odontología) pendientes de **co-firma** del titular *(confirmado: MVP)* | M |
| RF-ECE-09 | Formularios por especialidad. **Confirmados por el cliente**: odontología (odontograma + plan de tratamiento), gineco-obstetricia (historia GO + colposcopia), pediatría (crecimiento y desarrollo + cartilla de vacunación), oftalmología (refracción + fondo de ojo). MVP: motor de plantillas JSON; fase 2: componentes visuales | M (motor) / S (componentes) |
| RF-ECE-10 | Gráficas de evolución de signos y resultados (peso, TA, glucosa, HbA1c) | S |
| RF-ECE-11 | Adjuntar archivos (PDF, imágenes, fotos clínicas) con clasificación | M |
| RF-ECE-12 | Consentimiento informado con firma digital del paciente en tableta | S |
| RF-ECE-13 | Impresión de documentos con formato oficial: receta, nota, resumen, constancia, incapacidad | M |
| RF-ECE-14 | Certificados médicos (de salud, de defunción como referencia, incapacidad) con folio | S |
| RF-ECE-15 | Alertas clínicas: alergia vs. medicamento recetado, interacciones, duplicidad terapéutica, dosis máxima pediátrica | S |
| RF-ECE-16 | Dictado por voz / transcripción para notas | C |
| RF-ECE-17 | Exportación del expediente completo (PDF) para entrega al paciente o autoridad | M |
| RF-ECE-18 | Control de versiones y bitácora de quién leyó/modificó cada documento | M |
| RF-ECE-19 | Marca **"liberar al paciente"** por nota (desactivada por defecto): solo las notas liberadas por el médico se ven en el portal | M |
| RF-ECE-20 | Recetas e indicaciones impresas/enviadas en el idioma del paciente (es/en) | M |

## 3. Flujo de la consulta médica

```
1. Médico ve su lista de pacientes del día (estado: en espera, en triage, listo, en consulta, atendido)
2. Llama al paciente (opcional: pantalla de turnos en sala de espera)
3. Abre el expediente → ve resumen + signos del triage
4. Registra nota (plantilla) → diagnósticos CIE-10
5. Genera, desde la misma pantalla:
     · Receta  · Orden de laboratorio  · Orden de imagen
     · Incapacidad  · Interconsulta  · Próxima cita
6. Firma → la consulta queda cerrada → se generan cargos automáticos en caja
7. Imprime / envía al paciente por correo o WhatsApp (receta y órdenes con QR)
```

**Objetivo de usabilidad**: una consulta de seguimiento típica debe poder documentarse en **< 3 minutos** de captura.

## 4. Telemedicina (opcional)

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-TEL-01 | Citas de tipo "videoconsulta" con enlace seguro | S |
| RF-TEL-02 | Videollamada integrada (WebRTC o proveedor como Daily/Twilio/Jitsi) | S |
| RF-TEL-03 | Cobro previo en línea para teleconsulta | S |
| RF-TEL-04 | Receta electrónica enviada al paciente | S |

*(v0.2: el cliente la quiere para Medicina Interna, Dermatología, Psicología y Nutrición → sube a **S**, fase 3)*

## 5. Ideas específicas del módulo 💡

- **Pantalla de resumen "en 10 segundos"**: lo que el médico necesita saber antes de saludar al paciente.
- **Copiar nota anterior** como base (con advertencia para no arrastrar datos obsoletos).
- **Frases rápidas / snippets** (`.normal` → "Exploración física sin alteraciones…").
- **Cuestionario previo** que llena el paciente desde su teléfono en sala de espera (motivo de consulta, síntomas), prellenando el apartado subjetivo.
- **Asistente de IA** que resume el historial largo, sugiere códigos CIE-10 a partir del texto o redacta la nota desde un dictado (siempre con revisión y firma del médico).
