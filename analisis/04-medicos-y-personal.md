# 04 · Médicos y personal

## 1. Catálogo de médicos

| Dato | Detalle |
|------|---------|
| Datos personales | Nombre, foto, contacto, RFC, CURP |
| Datos profesionales | **Cédula profesional**, cédula(s) de especialidad, universidad, certificación del consejo de especialidad y vigencia |
| Especialidades | Una o varias (Medicina general, Pediatría, Ginecología, Cardiología, …) |
| Tipo de relación | Empleado (nómina), honorarios, externo que renta consultorio, externo que solo refiere |
| Consultorio(s) | Asignación fija o por turno |
| Servicios que ofrece | Consulta primera vez, subsecuente, procedimientos, con duración y precio propios |
| Firma | Imagen de firma autógrafa (para impresión) + firma electrónica |
| Perfil público | Biografía, foto, idiomas, para el portal de citas |
| Esquema de pago | % por consulta, tarifa fija, renta de consultorio, honorarios por procedimiento |

## 2. Requerimientos

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-MED-01 | Alta/edición de médicos con especialidades y cédulas | M |
| RF-MED-02 | Alerta de vencimiento de certificación de consejo | C |
| RF-MED-03 | Configuración de **horarios de atención** por día, consultorio y sede (plantillas semanales) | M |
| RF-MED-04 | Registro de **ausencias**: vacaciones, congresos, incapacidades; bloqueo automático de agenda y reprogramación de citas afectadas | M |
| RF-MED-05 | Servicios y precios propios por médico (precio de consulta varía entre especialistas) | M |
| RF-MED-06 | Configuración de duración de cita por tipo (primera vez 40 min, subsecuente 20 min) | M |
| RF-MED-07 | **Cálculo de honorarios / comisiones** por periodo según esquema (% de consulta, procedimientos, estudios referidos) | S |
| RF-MED-08 | Estado de cuenta del médico externo (rentas, comisiones, retenciones) | S |
| RF-MED-09 | Plantillas, favoritos (diagnósticos, medicamentos, estudios) por médico | S |
| RF-MED-10 | Perfil público para portal / directorio | S |
| RF-MED-11 | Médicos referentes externos con seguimiento de pacientes referidos | C |

## 3. Personal no médico

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-PER-01 | Catálogo de personal (enfermería, técnicos, administrativos) con rol y área | M |
| RF-PER-02 | Roles de turno de enfermería y técnicos (turnos matutino/vespertino/nocturno/jornada acumulada) | S (tipo C) |
| RF-PER-03 | Registro de entrada/salida (checador) | C |
| RF-PER-04 | Integración con nómina | W (fuera de alcance; exportar a sistema de nómina existente) |

## 4. Consultorios y recursos

Los consultorios se modelan como **recursos agendables** (ver [06 · Áreas](06-areas-y-servicios.md)), lo que permite:

- Evitar que dos médicos reserven el mismo consultorio a la misma hora.
- Rentar consultorios por bloque horario a médicos externos.
- Medir ocupación por consultorio.

## 5. Ideas 💡

- **Panel del médico**: citas del día, pacientes en espera, resultados nuevos pendientes de revisar, recetas por renovar, ingresos del mes.
- **Liquidación automática semanal/quincenal** a médicos externos con desglose descargable.
- **Evaluación de satisfacción** por médico (encuesta post-consulta).
