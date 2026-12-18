# 01 · Módulos y eventos de dominio

## 1. Catálogo de módulos (MVP)

| Módulo | Esquema BD | Responsabilidad | Es dueño de |
|--------|-----------|-----------------|-------------|
| `plataforma` | `plataforma` | Infraestructura compartida: contexto de tenant, transacciones, outbox, folios, archivos (S3), PDF, idempotencia, i18n, reloj | outbox, folio_secuencia, archivo, idempotencia |
| `identidad` | `identidad` | Usuarios, autenticación, 2FA, sesiones, roles, permisos, acceso de emergencia | usuario, sesion, rol, permiso, usuario_rol, acceso_emergencia |
| `organizacion` | `organizacion` | Tenant, sedes, áreas, recursos (consultorios), configuración por sede | tenant, sede, area, recurso, configuracion |
| `catalogos` | `catalogos` | Servicios, listas de precios, precios, impuestos, especialidades, catálogos globales (CIE-10, SAT, códigos postales) | servicio, lista_precio, precio, tasa_impuesto, especialidad, cie10, sat_*, cp |
| `auditoria` | `auditoria` | Bitácora append-only y su sellado por hash | evento |
| `pacientes` | `pacientes` | Datos demográficos, identificadores, contactos, consentimientos, datos fiscales, confidencialidad, duplicados y fusión | paciente, identificador, contacto, consentimiento, datos_fiscales, acceso_autorizado |
| `medicos` | `medicos` | Médicos, cédulas, especialidades, esquemas de pago, vínculo con usuario y emisor fiscal | medico, cedula, medico_especialidad, esquema_pago |
| `agenda` | `agenda` | Horarios, ausencias, bloqueos, disponibilidad, citas y estados, check-in, tablero, política de no-show | horario, ausencia, bloqueo, cita, cita_evento, politica_inasistencia |
| `expediente` | `expediente` | Encuentros, notas, plantillas, signos vitales, diagnósticos, alergias, recetas, órdenes, adjuntos clínicos, liberación al paciente | encuentro, plantilla, nota, nota_liberacion, signos_vitales, diagnostico, alergia, receta, receta_item, orden, orden_item, documento_clinico |
| `firma` | `firma` | CA interna, certificados, firmas, co-firmas, sellos de tiempo, verificación | autoridad_certificadora, certificado, firma, sello_tiempo, lote_sello |
| `caja` | `caja` | Cuentas, cargos, descuentos y su autorización, pagos, anticipos, cajas, turnos y cortes, tipo de cambio | cuenta, cargo, autorizacion_descuento, pago, pago_forma, aplicacion_pago, caja, turno, movimiento_efectivo, tipo_cambio |
| `facturacion` | `facturacion` | Emisores, series, CFDI (individual y global), cancelación, exportación contable | emisor, serie, cfdi, cfdi_concepto, cfdi_relacion |
| `notificaciones` | `notificaciones` | Plantillas de mensajes (es/en), envío por WhatsApp/correo, webhooks, respuestas de botones | plantilla_mensaje, mensaje, webhook_entrante |
| `reportes` | `reportes` | Vistas de solo lectura y consultas de reportes, exportación a Excel/PDF | (solo vistas) |

**Fases posteriores:** `portal`, `convenios`, `liquidaciones`, `farmacia`, `inventario`, `laboratorio`, `imagen`, `telemedicina`. Cada uno será un módulo nuevo con su propio esquema; ninguno obliga a cambiar los existentes, solo a suscribirse a sus eventos.

## 2. Dependencias permitidas

Un módulo puede **llamar a la API pública** (servicio exportado en su `index.ts`) de los módulos de los que depende. Las dependencias forman un grafo **acíclico**; si hace falta un flujo inverso, se usa un **evento**.

```mermaid
flowchart BT
    PLA[plataforma]
    ID[identidad] --> PLA
    ORG[organizacion] --> PLA
    AUD[auditoria] --> PLA
    CAT[catalogos] --> ORG
    PAC[pacientes] --> CAT
    MED[medicos] --> CAT
    MED --> ID
    FIR[firma] --> ID
    CAJ[caja] --> PAC
    CAJ --> CAT
    EXP[expediente] --> PAC
    EXP --> MED
    EXP --> FIR
    AGE[agenda] --> PAC
    AGE --> MED
    AGE --> EXP
    AGE --> CAJ
    FAC[facturacion] --> CAJ
    NOT[notificaciones] --> PAC
    REP[reportes] -.solo lectura.-> PLA
```

Reglas:
- Todos los módulos pueden usar `plataforma`, `auditoria` (para registrar eventos) e `identidad` (para leer el usuario actual vía el contexto de la petición).
- `reportes` **no** llama servicios: lee vistas SQL en el esquema `reportes`, que son el único lugar donde se permiten *joins* entre esquemas.
- Las **llaves foráneas entre esquemas sí se permiten** (por ejemplo, `agenda.cita.paciente_id → pacientes.paciente.id`): dan integridad sin acoplar código.
- Las reglas se hacen cumplir con `eslint-plugin-boundaries` (ver [07](07-estructura-del-monorepo.md)).

## 3. API pública de cada módulo (MVP, resumida)

| Módulo | Métodos expuestos a otros módulos |
|--------|-----------------------------------|
| `pacientes` | `obtenerResumen(id)`, `obtenerIdiomaYContacto(id)`, `nivelConfidencialidad(id)`, `datosFiscales(id)` |
| `medicos` | `obtener(id)`, `porUsuario(usuarioId)`, `esquemaPagoVigente(medicoId, fecha)`, `emisorFiscal(medicoId)` |
| `catalogos` | `resolverPrecio({servicioId, medicoId, sedeId, listaPrecioId, fecha})`, `tasaImpuesto({servicioId, sedeId, fecha})`, `servicio(id)` |
| `expediente` | `abrirEncuentro({citaId?, pacienteId, medicoId, sedeId, tipo})`, `tieneRelacionDeAtencion(usuarioId, pacienteId)` |
| `firma` | `firmar({documentoTipo, documentoId, version, contenidoCanonico, pin, rol})`, `verificar(firmaId)` |
| `caja` | `generarCargo({...})`, `coberturaParaCheckIn(citaId)`, `registrarAnticipo({...})`, `cancelarCargosDeOrigen(origen)` |
| `agenda` | (ninguno; solo publica eventos) |
| `notificaciones` | `encolar({pacienteId, plantilla, variables, relacionado})` |

## 4. Eventos de dominio

Los eventos se escriben en `plataforma.outbox` **dentro de la misma transacción** que el cambio que los origina. El `worker` los lee en orden (`FOR UPDATE SKIP LOCKED`), los despacha a los *handlers* suscritos y los marca como procesados. Garantía: **al menos una vez** → todos los *handlers* son **idempotentes** (usan `evento_id` como llave de idempotencia).

Formato:

```ts
interface EventoDominio<T> {
  id: string;            // UUIDv7
  tipo: string;          // 'agenda.cita.no_asistio'
  version: 1;
  tenantId: string;
  sedeId?: string;
  ocurridoEn: string;    // ISO 8601 UTC
  actorId?: string;      // usuario que lo provocó (null si fue un job)
  datos: T;
}
```

**Publicar** (cualquier módulo, en la transacción del cambio): `publicador.publicar(tx, { tipo, datos, sedeId? })` (`PublicadorEventos`, en `plataforma/eventos`). Tenant y actor salen del contexto; sin tenant falla. Si la transacción hace rollback, el evento no existe.

**Suscribirse**: método de un provider con `@ManejadorEvento('tipo', { nombre: 'modulo.handler' })`, firma `(evento, tx) => Promise<void>`. El `nombre` es estable (llave de idempotencia en `outbox_consumo`; no renombrar) y único: un duplicado impide arrancar el worker. Todo efecto en BD debe hacerse con el `tx` recibido.

**Despacho** (worker, `DespachadorOutbox`, intervalo de 1 s, `OUTBOX_INTERVALO_MS`): por tenant toma hasta 50 eventos listos (`FOR UPDATE SKIP LOCKED`, por `id`). Cada handler corre en un **SAVEPOINT** junto con su fila de `outbox_consumo`: si falla, solo se revierten sus efectos y los demás handlers del evento siguen. Un evento se marca `procesado_en` cuando todos sus handlers están consumidos (sin handlers: procesado). Si alguno falló: `intentos + 1`, `ultimo_error` (solo el mensaje, 500 caracteres; nunca `datos`) y `disponible_en = now() + min(2^intentos × 5 s, 1 h)` ±20%. Al 10.º intento se fija `fallido_en` y deja de tomarse (requiere intervención manual; `estadoOutbox(tenantId)` expone pendientes, fallidos y el más antiguo, para la 3.8). Intervalo simple: BullMQ llegará cuando haya colas reales.

### Catálogo (MVP)

| Evento | Publicado por | Datos clave | Suscriptores → efecto |
|--------|---------------|-------------|------------------------|
| `agenda.cita.agendada` | agenda | citaId, pacienteId, medicoId, inicio, origen | notificaciones → confirmación por WhatsApp |
| `agenda.cita.reprogramada` | agenda | citaId, inicioAnterior, inicioNuevo | notificaciones → aviso; caja → mueve anticipo a la nueva cita |
| `agenda.cita.cancelada` | agenda | citaId, motivo, canceladaPor, horasDeAnticipacion | caja → aplica la política de cancelación tardía (cargo) o libera el anticipo; notificaciones → aviso |
| `agenda.cita.no_asistio` | agenda | citaId, politicaId | caja → cargo de no-show según política |
| `agenda.cita.llegada` | agenda | citaId, cargoId | tablero (WebSocket) → aparece en "pendiente de pago". *El cargo de la consulta lo genera la agenda de forma **síncrona** con `caja.generarCargo()` en la misma transacción, para que caja lo vea al instante* |
| `agenda.cita.en_sala` | agenda | citaId, encuentroId | tablero (WebSocket) |
| `agenda.cita.atendida` | agenda | citaId, encuentroId | notificaciones → encuesta (fase 2) |
| `caja.pago.registrado` | caja | pagoId, cargosAplicados[], citaIds[] | agenda → si la cita quedó cubierta, pasa a `en_sala`; facturacion → si se pidió factura, crea el CFDI |
| `caja.cargo.cancelado` | caja | cargoId, motivo | facturacion → alerta si ya estaba facturado |
| `caja.turno.cerrado` | caja | turnoId, diferencias | notificaciones → alerta a gerencia si hay diferencia |
| `expediente.nota.firmada` | expediente | notaId, encuentroId, serviciosAdicionales[] | caja → cargos por procedimientos adicionales; agenda → la cita pasa a `atendida` |
| `expediente.nota.requiere_cofirma` | expediente | notaId, supervisorId | notificaciones (internas) → aviso al titular |
| `expediente.receta.emitida` | expediente | recetaId, pacienteId, idioma | notificaciones → enlace a la receta en PDF |
| `firma.documento.firmado` | firma | firmaId, documento | worker → solicita el sello de tiempo |
| `facturacion.cfdi.timbrado` | facturacion | cfdiId, uuid | notificaciones → envío de PDF y XML por correo |
| `notificaciones.respuesta.recibida` | notificaciones | mensajeId, citaId, accion (confirmar/cancelar) | agenda → confirma o cancela la cita |
| `pacientes.paciente.fusionado` | pacientes | origenId, destinoId | todos los módulos con `paciente_id` → reasignan (job de mantenimiento) |

### Jobs programados (worker)

| Job | Frecuencia | Qué hace |
|-----|------------|----------|
| `recordatorios.citas` | cada 15 min | Encola recordatorios a 24 h y 2 h (configurable por sede), en la zona horaria de la sede |
| `agenda.detectar_no_show` | cada 15 min | Marca `no_asistio` las citas sin llegada después de la tolerancia (si la sede lo tiene automático) |
| `auditoria.sellar` | cada 1 min | Calcula la cadena de hashes de los eventos de bitácora nuevos |
| `firma.lote_sellos` | según configuración (por documento o diario) | Pide sellos de tiempo a la TSA/PSC |
| `caja.tipo_cambio` | diario 12:30 (hora de CDMX) | Descarga el FIX de Banxico (si la fuente es automática) |
| `facturacion.global` | diario / mensual según configuración | Prepara la factura global de los tickets no facturados |
| `plataforma.limpieza` | diario | Purga claves de idempotencia y sesiones vencidas |

## 5. Comunicación síncrona vs. asíncrona

| Usar llamada síncrona (API pública) cuando… | Usar evento cuando… |
|---------------------------------------------|---------------------|
| El resultado se necesita para responder la petición (precio, cobertura para check-in) | El efecto puede ocurrir después (enviar WhatsApp, timbrar) |
| Ambos cambios deben ser atómicos (abrir encuentro al pasar a sala) | Un módulo de "abajo" necesita reaccionar a uno de "arriba" (caja → agenda) |
| — | Hay que llamar a un sistema externo |

Las llamadas síncronas comparten la **misma transacción** a través del contexto de la petición (`nestjs-cls`), así que un check-in que abre el encuentro y genera el cargo es todo o nada.
