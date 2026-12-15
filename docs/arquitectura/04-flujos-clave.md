# 04 · Flujos clave

## 1. Máquina de estados de la cita

```mermaid
stateDiagram-v2
    [*] --> agendada
    agendada --> confirmada: paciente confirma (WhatsApp / recepción)
    agendada --> cancelada
    confirmada --> cancelada
    agendada --> reprogramada: crea una cita nueva (cita_origen_id)
    confirmada --> reprogramada
    agendada --> no_asistio: job o manual, tras la tolerancia
    confirmada --> no_asistio
    agendada --> llegada: check-in
    confirmada --> llegada: check-in
    llegada --> en_sala: pago / anticipo cubre el cargo<br/>o excepción autorizada
    llegada --> se_retiro
    en_sala --> en_atencion: médico abre la consulta
    en_sala --> se_retiro
    en_atencion --> atendida: nota firmada
    cancelada --> [*]
    reprogramada --> [*]
    no_asistio --> [*]
    se_retiro --> [*]
    atendida --> [*]
```

Reglas:
- `cancelada` con menos horas de anticipación que la política → evento con `horasDeAnticipacion` → caja genera el cargo de **cancelación tardía** si la política lo indica.
- `no_asistio` → cargo de no-show (porcentaje de la política sobre el precio resuelto del servicio). Si había anticipo, se aplica automáticamente.
- Un walk-in se crea directamente en `llegada` (con `es_walk_in = true`).
- Cada transición se valida en `CitaMaquinaEstados` (código de dominio puro, con pruebas unitarias) y se registra en `agenda.cita_evento`.

## 2. Agendar y recordar

```mermaid
sequenceDiagram
    autonumber
    actor R as Recepción
    participant API as API (agenda)
    participant CAT as catalogos
    participant DB as PostgreSQL
    participant W as Worker
    participant N as notificaciones
    participant WA as WhatsApp Cloud API
    actor P as Paciente

    R->>API: GET /disponibilidad?medico&fecha
    API->>DB: horarios − ausencias − bloqueos − citas activas
    API-->>R: Espacios libres (hora de la sede)
    R->>API: POST /citas
    API->>CAT: resolverPrecio(servicio, médico, sede, lista)
    API->>DB: INSERT cita (EXCLUDE evita empalmes) + outbox agenda.cita.agendada
    alt empalme
        DB-->>API: 23P01 exclusion_violation
        API-->>R: 409 CITA_EMPALMADA
    end
    API-->>R: 201 cita
    W->>DB: lee outbox
    W->>N: encolar(cita_confirmacion, idioma del paciente)
    N->>WA: Plantilla con botones [Confirmar] [Cancelar]
    Note over W: Job cada 15 min
    W->>N: recordatorio 24 h / 2 h
    N->>WA: Plantilla de recordatorio
    P->>WA: Presiona [Confirmar]
    WA->>API: POST /webhooks/whatsapp (X-Hub-Signature-256)
    API->>DB: guarda webhook crudo → 200 inmediato
    W->>N: procesa → notificaciones.respuesta.recibida
    W->>API: (handler en agenda) cita → confirmada
```

## 3. Check-in con cobro anticipado

```mermaid
sequenceDiagram
    autonumber
    actor R as Recepción / Caja
    participant AGE as agenda
    participant EXP as expediente
    participant CAJ as caja
    participant DB as PostgreSQL

    R->>AGE: POST /citas/{id}/checkin
    AGE->>DB: BEGIN (app.tenant_id)
    AGE->>CAJ: generarCargo(origen=cita) — idempotente
    CAJ->>DB: cuenta abierta del paciente (o nueva, con la moneda de su lista de precios)
    CAJ->>DB: cargo (precio, impuesto de la sede, partición médico/centro, emisor)
    CAJ->>DB: aplica anticipos de la cita, si existen
    AGE->>CAJ: coberturaParaCheckIn(cita)
    alt cubierto (anticipo ≥ total) o convenio/aseguradora autorizado
        AGE->>EXP: abrirEncuentro(cita)
        AGE->>DB: cita → en_sala + outbox
    else falta pago
        AGE->>DB: cita → llegada (pendiente de pago) + outbox
    end
    AGE->>DB: COMMIT
    AGE-->>R: estado + saldo pendiente

    opt Paciente paga
        R->>CAJ: POST /pagos (Idempotency-Key) — formas mixtas MXN/USD
        CAJ->>DB: pago + pago_forma + aplicacion_pago + outbox caja.pago.registrado
        Note over AGE: Handler: si la cita quedó cubierta → abrir encuentro y pasar a en_sala
    end
```

Excepción: un gerente de sede (permiso `caja.excepcion_checkin.autorizar`) puede dejar pasar a un paciente sin pago con un motivo registrado (para convenios en la fase 2 será automático).

## 4. Consulta, firma y co-firma de pasante

```mermaid
sequenceDiagram
    autonumber
    actor PA as Pasante
    actor T as Médico titular
    participant EXP as expediente
    participant FIR as firma
    participant DB as PostgreSQL
    participant W as Worker

    PA->>EXP: Abre el encuentro (cita → en_atencion)
    EXP-->>PA: Resumen: alergias, diagnósticos activos, medicamentos, últimos signos
    PA->>EXP: PUT /notas/{id} (borrador, autoguardado cada 10 s)
    PA->>EXP: POST /notas/{id}/firmar (PIN)
    EXP->>EXP: Valida el contenido contra el JSON Schema de la plantilla
    EXP->>FIR: firmar(rol=autor)
    EXP->>DB: nota → pendiente_cofirma + outbox expediente.nota.requiere_cofirma
    W-->>T: Aviso interno "Nota pendiente de co-firma"
    T->>EXP: Revisa la nota
    alt aprueba
        T->>EXP: POST /notas/{id}/cofirmar (PIN)
        EXP->>FIR: firmar(rol=cofirmante, mismo hash)
        EXP->>DB: nota → firmada + outbox expediente.nota.firmada
    else rechaza
        T->>EXP: POST /notas/{id}/rechazar (motivo)
        EXP->>DB: nueva nota en borrador (copia) para el pasante; la rechazada queda como evidencia
    end
    W->>W: caja → cargos por procedimientos adicionales; agenda → cita atendida
    W->>W: firma → sello de tiempo
```

Para un médico titular, el flujo es igual pero sin co-firma: `borrador → firmada`.

## 5. Cobro multimoneda y CFDI

```mermaid
sequenceDiagram
    autonumber
    actor C as Cajero
    participant CAJ as caja
    participant FAC as facturacion
    participant W as Worker
    participant FM as Facturama
    participant N as notificaciones

    C->>CAJ: GET /pacientes/{id}/cargos-pendientes
    CAJ-->>C: Cargos (cuenta en USD, total 120.00 USD)
    C->>CAJ: POST /pagos {formas: [100 USD efectivo, 400 MXN tarjeta TC=17.25]}
    CAJ->>CAJ: 400 MXN / 17.25 = 23.19 USD → total 123.19 ≥ 120.00
    CAJ->>CAJ: Cambio: 3.19 USD → se entrega en MXN (55.03) o USD (configurable)
    CAJ-->>C: Ticket (folio, idioma del paciente)
    opt Paciente pide factura
        C->>FAC: POST /cfdi {pagoId, datosFiscalesId}
        FAC->>FAC: Agrupa cargos por emisor → 1 borrador de CFDI por emisor
        FAC-->>C: 202 en_proceso
        W->>FM: Timbrar (llave de idempotencia = cfdi.id)
        FM-->>W: UUID, XML
        W->>FAC: cfdi → timbrado; guarda XML; genera PDF (Gotenberg)
        W->>N: Envía PDF + XML por correo
    end
    Note over FAC: Tickets sin factura → factura global (job diario/mensual)
```

Reglas de redondeo: conversión con `decimal.js` a 6 decimales y redondeo **bancario** a 2 decimales al final de cada línea; el tipo de cambio queda guardado en `pago_forma`.

## 6. Corte de caja

1. El cajero abre su turno con fondo en MXN y USD.
2. Todos los pagos y movimientos de efectivo quedan ligados al turno.
3. Al cerrar, captura lo contado por moneda **sin ver lo esperado** (cierre a ciegas).
4. El sistema calcula lo esperado por moneda y forma de pago, y las diferencias.
5. Si hay diferencia mayor a un umbral → evento `caja.turno.cerrado` → alerta al gerente de sede.
6. Se genera el PDF del corte y el turno queda inmutable.

## 7. Recordatorios y zona horaria

- `agenda.cita.inicio` se guarda en UTC.
- El job calcula "24 h antes" en UTC, pero el **texto** del mensaje usa la hora civil de la sede (`America/Tijuana`), formateada en el idioma del paciente (`es-MX` / `en-US`).
- No se envían mensajes entre las 21:00 y las 08:00 hora de la sede (configurable); los recordatorios que caen en ese rango se adelantan.
- Los horarios de los médicos se guardan como hora civil más día de la semana, por lo que siguen siendo correctos cuando cambia el horario de verano.

## 8. Migración (resumen; ver ADR-009)

```mermaid
flowchart LR
    A[Exportaciones del<br/>sistema actual<br/>CSV/Excel/Word/PDF] --> B[Esquema staging<br/>tablas crudas]
    B --> C[Limpieza y mapeo<br/>tools/migracion]
    C --> D{Validación}
    D -- errores --> E[Reporte para el cliente<br/>corrige y reenvía]
    D -- ok --> F[Carga a esquemas reales<br/>mediante servicios de dominio]
    F --> G[Conciliación<br/>conteos y muestreo]
```
