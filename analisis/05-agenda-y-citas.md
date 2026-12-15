# 05 · Agenda y citas

## 1. Conceptos

- **Agenda**: disponibilidad de un **recurso** (médico, consultorio, equipo de imagen, sala de procedimientos, laboratorio) en el tiempo.
- **Bloque / slot**: unidad de tiempo disponible, derivada de los horarios del médico menos ausencias y citas existentes.
- **Cita**: reserva de uno o varios recursos para un paciente y un servicio.
- **Tipos de cita**: primera vez, subsecuente, procedimiento, estudio de laboratorio, estudio de imagen, videoconsulta, urgencia (sin cita).

## 2. Estados de una cita

```
 Solicitada ──► Agendada ──► Confirmada ──► En sala (check-in) ──► En triage ──► En consulta ──► Atendida
     │              │             │                 │
     │              ├──► Reprogramada               └──► Se retiró sin atención
     │              ├──► Cancelada (paciente / centro, con motivo)
     │              └──► No asistió (no-show)
     └──► Rechazada (si requiere aprobación)
```

## 3. Requerimientos

### Agendamiento

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-AGE-01 | Vista de agenda por día / semana / mes, por médico, por consultorio, por especialidad | M |
| RF-AGE-02 | Búsqueda del **primer espacio disponible** por especialidad, médico, sede o servicio | M |
| RF-AGE-03 | Crear cita en ≤ 3 clics desde recepción (paciente nuevo o existente) | M |
| RF-AGE-04 | Validación de empalmes de médico, consultorio y paciente | M |
| RF-AGE-05 | Duración automática según tipo de servicio y médico | M |
| RF-AGE-06 | Sobrecupo controlado (permitido solo con permiso y marcado visualmente) | S |
| RF-AGE-07 | Citas recurrentes (terapias, hemodiálisis, rehabilitación, control prenatal) | S |
| RF-AGE-08 | Citas que requieren varios recursos (médico + sala + equipo) | S |
| RF-AGE-09 | Reprogramación arrastrando la cita (drag & drop) | S |
| RF-AGE-10 | Motivo obligatorio en cancelaciones; estadística de motivos | M |
| RF-AGE-11 | **Lista de espera**: al cancelarse una cita, ofrecer el espacio a pacientes en lista | S |
| RF-AGE-12 | Indicaciones de preparación por servicio (ayuno, vejiga llena) enviadas automáticamente | S |
| RF-AGE-13 | Validación de cobertura de convenio / aseguradora al agendar | S |
| RF-AGE-14 | Anticipo para reservar (configurable por servicio / médico). *v0.2: el cliente cobra **antes** de la consulta* | M (anticipo en caja) / S (pago en línea, fase 2) |
| RF-AGE-15 | Bloqueos manuales de agenda (juntas, comida, imprevistos) | M |
| RF-AGE-16 | **Modo de agenda por médico y por bloque horario**: abierta (autoagendable) / solo recepción / solo referidos / solo lista de espera *(v0.2)* | M |
| RF-AGE-17 | **Política de no-show** por especialidad o médico: horas mínimas para cancelar (12–24 h) y % de cargo (50–100 %); cargo automático al marcar "no asistió"; condonación con autorización *(v0.2)* | M |

### Comunicación con el paciente

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-AGE-20 | Confirmación de cita por **WhatsApp** (canal principal) y correo como respaldo, en el idioma del paciente (es/en) | M |
| RF-AGE-21 | Recordatorio automático (ej. 24 h y 2 h antes) con botones Confirmar / Cancelar / Reprogramar | M |
| RF-AGE-22 | Plantillas de mensajes configurables | S |
| RF-AGE-23 | Registro de cada mensaje enviado y su estado (entregado, leído, respondido) | S |
| RF-AGE-24 | Encuesta de satisfacción posterior a la consulta | C |

### Autoagendamiento (portal / app / WhatsApp)

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-AGE-30 | Portal web público bilingüe para agendar: elegir especialidad → médico → fecha/hora (solo bloques con agenda abierta) | S (fase 2, obligatorio para el cliente) |
| RF-AGE-31 | Reglas: qué servicios se pueden autoagendar, anticipación mínima/máxima, límite de citas por paciente | S |
| RF-AGE-32 | Verificación del paciente (OTP por SMS/WhatsApp) | S |
| RF-AGE-33 | Widget embebible en el sitio web del centro | C |
| RF-AGE-34 | Bot de WhatsApp para agendar / consultar / cancelar | S (fase 2, obligatorio para el cliente) |
| RF-AGE-35 | Sincronización con Google Calendar / Outlook del médico (solo lectura de bloqueos o exportación) | C |

### Recepción y sala de espera

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-AGE-40 | **Check-in** del paciente: marca hora de llegada, verifica datos, adeudos, convenio | M |
| RF-AGE-41 | Tablero de flujo del día: quién está en sala, en triage, en consulta, tiempos de espera | M |
| RF-AGE-42 | Atención sin cita (walk-in) que se inserta en la cola del médico | M |
| RF-AGE-43 | Pantalla de turnos en sala de espera (nombre abreviado o número de turno, consultorio) | C |
| RF-AGE-44 | Check-in por QR / kiosco | C |

## 4. Reglas de negocio

**Confirmadas por el cliente (v0.2):**
- ✅ El cobro es **antes** de la consulta (o con anticipo). Pago posterior solo en convenios empresariales o aseguradoras.
- ✅ No-show con cargo del 50–100 % según especialidad si no se cancela con 12–24 h de anticipación; el sistema lo aplica automáticamente.
- ✅ Autoagendamiento por web y WhatsApp, controlado por médico y horario (no todos aceptan agenda abierta).

**Pendientes ⚠️:**
- ¿Cómo se cobra el no-show: en el siguiente pago, con el anticipo retenido o con tarjeta guardada? (P-05)
- ¿Cuánto tiempo de tolerancia antes de marcar no-show?
- ¿Las citas subsecuentes tienen precio diferente o son gratuitas dentro de X días?
- ¿Quién puede ver la agenda de quién? (Médicos externos suelen querer privacidad.)

## 5. Indicadores derivados

- Ocupación de agenda por médico/consultorio.
- Tasa de no-show y de cancelación (y motivos).
- Tiempo de espera (llegada → consulta) y duración real de consulta vs. programada.
- Tiempo para la próxima cita disponible por especialidad (*third next available*).
- Origen de las citas (recepción, teléfono, portal, WhatsApp).
