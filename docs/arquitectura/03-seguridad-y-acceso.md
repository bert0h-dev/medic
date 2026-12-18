# 03 · Seguridad y control de acceso

## 1. Capas de defensa

```mermaid
flowchart LR
    A[TLS + HSTS<br/>proxy] --> B[Rate limiting<br/>Redis]
    B --> C[Autenticación<br/>sesión + 2FA]
    C --> D[Contexto de petición<br/>tenant, sede, usuario]
    D --> E[Guard de permisos<br/>RBAC]
    E --> F[Guard de acceso clínico<br/>relación + confidencialidad]
    F --> G[Servicio de dominio<br/>reglas de negocio]
    G --> H[PostgreSQL<br/>RLS + triggers + CHECK]
    G --> I[Bitácora<br/>append-only]
```

## 2. Autenticación del personal (ADR-007)

| Aspecto | Diseño |
|---------|--------|
| Credenciales | Correo + contraseña. **Argon2id** (memoria 64 MB, t=3). Mínimo 12 caracteres; se rechazan contraseñas filtradas conocidas (lista local de las más comunes) |
| 2FA | **TOTP obligatorio** para todo el personal (Google Authenticator, Microsoft Authenticator, etc.) + 10 códigos de recuperación de un solo uso (guardados con hash) |
| Flujo del 2FA | Dos pasos. El login crea una sesión *pendiente* (`segundo_factor_en` null; solo sirve para el 2FA y el logout, el resto da 403 `SEGUNDO_FACTOR_REQUERIDO`) y responde `segundoFactor: 'configurar'` (primer ingreso: `POST /auth/2fa/configurar` devuelve la URI otpauth con emisor `CMP` y el correo como etiqueta; el secreto no se muestra suelto) o `'verificar'`. `POST /auth/2fa/verificar` acepta el TOTP (RFC 6238, SHA1, 6 dígitos, 30 s, ±1 paso) o, con el 2FA ya activo, un código de recuperación. Al cumplirse **se rota el token** de sesión (ADR-007) y, en la activación, se entregan los 10 códigos una sola vez. Los intentos fallidos suman al mismo contador y bloqueo que la contraseña (el login por sí solo no lo reinicia: solo el 2FA completado) y se limitan a 5/min por sesión |
| Anti-replay | `usuario.totp_ultimo_paso`: se rechaza un código cuyo paso sea ≤ al último aceptado, aun dentro de la ventana de ±1 paso |
| Códigos de recuperación | 10 códigos de 16 caracteres base32 (80 bits) mostrados como `XXXXXXXX-XXXXXXXX`; se normalizan al verificar (mayúsculas, sin guiones ni espacios). Se guardan como SHA-256 hex y cada uno se elimina al usarse |
| Cifrado del secreto TOTP | AES-256-GCM en la aplicación; formato del `bytea`: `[versión=1][IV 12 B][tag 16 B][texto]`. Clave en la variable `TOTP_CLAVE_CIFRADO` (32 bytes en base64, `openssl rand -base64 32`; obligatoria). Pendiente: llevarla a un KMS y rotarla (la versión del formato lo permite) |
| Sesión | Token opaco aleatorio de 256 bits en cookie `HttpOnly; Secure; SameSite=Strict; Path=/api`. En la BD y en Redis solo se guarda su **SHA-256** |
| Expiración | Por inactividad: 15 min en roles clínicos y de caja, 30 min en administración (configurable por rol). Absoluta: 12 h |
| Tenant en el login | El cuerpo de `POST /auth/login` lleva `tenant` (slug), `email` y `contrasena` (ADR-011) |
| Bloqueo | Cada múltiplo de 5 fallos consecutivos bloquea `15 min × 2^(n/5 − 1)` (15, 30, 60 min…) con tope de 24 h; el éxito reinicia el contador. Mientras dure, el login responde 423 sin verificar la contraseña. Pendiente: alerta al administrador tras 3 bloqueos en 24 h |
| Errores de login | `CREDENCIALES_INVALIDAS` 401 (tenant o correo inexistentes, contraseña mala, usuario `baja` o `bloqueado` por un administrador: misma respuesta y mismo tiempo), `CUENTA_BLOQUEADA` 423, `DEMASIADAS_PETICIONES` 429 con `Retry-After`, `NO_AUTENTICADO` 401 (cookie ausente, inválida o expirada), `CABECERA_REQUERIDA` 403 (falta `X-Requested-With`) |
| CSRF | `SameSite=Strict` + encabezado `X-Requested-With` obligatorio en peticiones que modifican |
| Cambio de usuario | En estaciones compartidas (recepción), "cambiar usuario" cierra la sesión anterior sin recargar la aplicación |
| Recuperación | Enlace de un solo uso (30 min) al correo; exige 2FA para completarse. Si se perdió el 2FA, lo restablece un administrador (`POST /usuarios/:id/restablecer-2fa`, evento `2fa_restablecido`); ver §2.1 |
| Sede activa | El usuario elige su sede activa al entrar (si tiene varias); queda en la sesión y define qué datos operativos ve |

### 2.1 Alta de usuarios, contraseñas y restablecimientos (3.5)

- **Alta** (`POST /usuarios`): el administrador captura nombre, correo (único por tenant), idioma y roles. El sistema genera una **contraseña temporal** aleatoria de 16 caracteres (alfabeto sin ambiguos, `XXXX-XXXX-XXXX-XXXX`) que se devuelve **una sola vez** en esa respuesta (no se guarda en claro ni se registra en la bitácora) y marca `usuario.debe_cambiar_contrasena`. Se entrega al usuario por un canal propio de la clínica, nunca por correo o WhatsApp automáticos.
- **Primer ingreso**: el login responde `pasoPendiente: 'cambiar_contrasena'` (antes que `configurar_2fa` / `verificar_2fa`; `segundoFactor` se conserva por compatibilidad). Mientras la marca esté puesta, `2fa/configurar` y `2fa/verificar` responden 403 `CAMBIO_CONTRASENA_REQUERIDO`. `POST /auth/contrasena` (`{actual, nueva}`, sesión pendiente o completa) valida la política, re-hashea con Argon2id, quita la marca, cierra las demás sesiones del usuario y registra `contrasena_cambiada`; se limita a 5 intentos/min por sesión.
- **Política**: mínimo 12 caracteres; distinta de la actual; sin el correo ni partes (≥ 4 letras) del nombre o los apellidos; fuera de una lista corta de contraseñas comunes (`identidad/dominio/contrasenas-comunes.ts`; ampliarla antes de producción). Error `CONTRASENA_DEBIL` (422); actual incorrecta: `CONTRASENA_INCORRECTA` (422).
- **Restablecimientos** (`identidad.usuario.editar`): `restablecer-contrasena` genera otra temporal (una vez), marca el cambio obligatorio, limpia el bloqueo por intentos y revoca todas las sesiones; `restablecer-2fa` borra secreto y códigos de recuperación, deja `totp_activo = false` y revoca las sesiones (el siguiente login pide configurar el 2FA). Ambos quedan en la bitácora (`contrasena_restablecida`, `2fa_restablecido`).
- **Bloqueo** (`identidad.usuario.bloquear`): bloquear pone `estado = 'bloqueado'` y revoca todas sus sesiones en la BD y en Redis (efecto inmediato); nadie puede bloquearse a sí mismo. Desbloquear lo reactiva y limpia `bloqueado_hasta` e `intentos_fallidos`.
- **Roles**: los de sistema (`tenant_id` null) son de solo lectura (`ROL_DE_SISTEMA`, 409); cada tenant crea los suyos (`identidad.rol.administrar`) sin borrarlos. Al cambiar los roles de un usuario o los permisos de un rol se invalida la caché de permisos de los usuarios afectados.
- **Roles y escalada** (decidido en 3.5): con `identidad.usuario.editar` se puede asignar a otros **cualquier rol de sistema** (así el `administrador` sembrado da de alta médicos y recepción aunque no posea sus permisos). Los **roles del tenant** solo se asignan a otros si el actor posee todos sus permisos, y lo mismo vale para crear o editar los permisos de un rol del tenant (403 `ESCALADA_DE_PRIVILEGIOS`; solo se comprueba lo que se agrega, en la sede activa del actor). **Nadie se asigna ni se quita roles a sí mismo** (409 `AUTOGESTION_NO_PERMITIDA`; tampoco puede bloquearse). Además, bloquear o cambiar roles nunca puede dejar al tenant sin un usuario activo con `identidad.rol.administrar` (409 `CONFLICTO`, la transacción se revierte); editar los permisos de un rol no comprueba esto.
- **Riesgo conocido**: quien puede restablecer la contraseña y el 2FA de otro usuario puede tomar su cuenta (conoce la temporal y configura su propio TOTP). Está limitado por permiso y queda en la bitácora; revisar antes de producción.

El **portal del paciente** (fase 2) usará otro esquema de autenticación: OTP por WhatsApp o correo + sesión propia, separada de la del personal.

## 3. Contexto de petición

Un *middleware* construye el contexto (guardado con `nestjs-cls` en AsyncLocalStorage) y lo usan todas las capas:

```ts
interface ContextoPeticion {
  tenantId: string;
  usuarioId: string;
  sesionId: string;
  sedeActivaId?: string;          // sin valor hasta elegirla (varias sedes permitidas)
  sedesPermitidas: string[];
  permisos: string[];             // efectivos para la sede activa (el guard crea un Set)
  roles: string[];
  descuentoMaxPct: string;        // el máximo de sus roles; string porque es numeric
  medicoId?: string;
  ip: string;
  userAgent: string;
  idioma: 'es' | 'en';
  tx?: Transaccion;               // transacción abierta con app.tenant_id fijado
}
```

**Sede activa.** Al completar el 2FA, si el usuario puede usar exactamente una sede, esta se fija sola (en `sesion.sede_activa_id` y en Redis); si tiene varias, elige con `POST /auth/sede-activa` (403 `ACCESO_DENEGADO` si no es de las suyas). `sedesPermitidas` son las sedes activas del tenant si algún `usuario_rol` tiene `sede_id` nulo, o las de sus `usuario_rol` si no.

**Caché de permisos.** Los permisos efectivos (roles de `usuario_rol` con `sede_id` nulo o igual a la sede activa; unión de sus permisos; mayor descuento) se calculan en el middleware de sesión y se guardan en Redis en `<prefijo>:permisos:<sesionId>:<version>`, con el TTL de la sesión. `version` es el contador `<prefijo>:permisos-version:<usuarioId>`: al cambiar roles o permisos de un usuario se llama a `PermisosService.invalidarPermisos(usuarioId)` (INCR), con lo que sus cachés dejan de valer en todas sus sesiones. La entrada guarda la sede para la que se calculó; al cambiar de sede se recalcula.

## 4. Autorización (RBAC)

### 4.1 Formato de permisos

`modulo.recurso.accion` → por ejemplo, `agenda.cita.crear`, `expediente.nota.firmar`, `caja.descuento.autorizar`.

En los controladores:

```ts
@Post(':id/firmar')
@RequierePermiso('expediente.nota.firmar')
@AccesoClinico({ pacienteDesde: 'nota' })   // guard de la sección 5
firmar(@Param('id') id: string, @Body() dto: FirmarNotaDto) { ... }
```

**Guard global, seguro por defecto** (`AccesoGuard`, `APP_GUARD`): toda ruta exige sesión con el 2FA cumplido (401 `NO_AUTENTICADO`; 403 `SEGUNDO_FACTOR_REQUERIDO` si está pendiente). Se declara lo contrario con decorador:

- `@Publica()`: sin sesión (login, `/salud/*`).
- `@SesionPendientePermitida()`: acepta sesión con el 2FA pendiente (rutas del 2FA y logout).
- `@RequierePermiso(...codigos)`: además exige sede activa (403 `SEDE_ACTIVA_REQUERIDA`) y **todos** los códigos en los permisos efectivos (403 `ACCESO_DENEGADO`).
- Sin decorador: solo sesión completa (`GET /auth/yo`, `POST /auth/sede-activa`). Esa lista es explícita en `apps/api/test/rutas.spec.ts`, que recorre todas las rutas y falla si alguna no declara su acceso.

Los módulos no importan `POOL_BD`: acceden a la BD con `BaseDatos.conTransaccion` (regla de ESLint).

### 4.2 Catálogo de permisos del MVP

| Módulo | Permisos |
|--------|----------|
| identidad | `identidad.usuario.{leer,crear,editar,bloquear}`, `identidad.rol.{leer,administrar}`, `identidad.acceso_emergencia.{solicitar,revisar}` |
| organizacion | `organizacion.sede.administrar`, `organizacion.recurso.administrar`, `organizacion.configuracion.administrar` |
| catalogos | `catalogos.servicio.{leer,administrar}`, `catalogos.precio.{leer,administrar}`, `catalogos.impuesto.administrar` |
| pacientes | `pacientes.paciente.{leer,crear,editar,fusionar}`, `pacientes.confidencialidad.administrar`, `pacientes.consentimiento.registrar` |
| medicos | `medicos.medico.{leer,administrar}`, `medicos.esquema_pago.{leer,administrar}` |
| agenda | `agenda.cita.{leer,crear,editar,cancelar,checkin,sobrecupo}`, `agenda.cita.leer_todas` (agenda de otros médicos), `agenda.horario.administrar`, `agenda.politica.administrar`, `agenda.no_show.condonar` |
| expediente | `expediente.leer`, `expediente.leer_todos` (sin relación de atención), `expediente.nota.{crear,firmar,cofirmar}`, `expediente.signos.registrar`, `expediente.receta.{crear,firmar}`, `expediente.orden.crear`, `expediente.documento.{subir,leer}`, `expediente.nota.liberar_paciente`, `expediente.exportar` |
| caja | `caja.cargo.{leer,crear_manual,cancelar}`, `caja.pago.{registrar,cancelar}`, `caja.descuento.aplicar`, `caja.turno.{abrir,cerrar,ver_todos}`, `caja.tipo_cambio.capturar`, `caja.excepcion_checkin.autorizar` |
| facturacion | `facturacion.cfdi.{emitir,cancelar,leer}`, `facturacion.global.emitir`, `facturacion.emisor.administrar`, `facturacion.exportar` |
| notificaciones | `notificaciones.plantilla.administrar`, `notificaciones.mensaje.leer` |
| reportes | `reportes.operativos.leer`, `reportes.financieros.leer`, `reportes.clinicos.leer`, `reportes.propios.leer` |
| auditoria | `auditoria.evento.leer` |

### 4.3 Roles de sistema (sembrados)

| Rol | Permisos (resumen) | Descuento máx. |
|-----|--------------------|:--------------:|
| `administrador` | Todos los de administración, catálogos, usuarios, reportes, auditoría. **Sin** acceso clínico | sin límite |
| `director_medico` | `expediente.leer_todos` (con bitácora), auditoría, reportes clínicos, revisión de accesos de emergencia, administración de plantillas, confidencialidad | sin límite |
| `gerente_sede` | Agenda, caja (todos los turnos de su sede), reportes operativos y financieros de su sede, condonar no-show, autorizar excepciones de check-in | 20 % |
| `medico` | Su agenda, expediente de sus pacientes, notas, firmar, recetas, órdenes, liberar notas, reportes propios | 0 % |
| `medico_pasante` | Igual que médico pero **sin** `expediente.nota.firmar` definitivo: su firma deja la nota en `pendiente_cofirma`; sin `expediente.receta.firmar` (la receta la firma el titular) | 0 % |
| `enfermeria` | Leer resumen clínico, registrar signos vitales y alergias, ver el tablero | 0 % |
| `recepcion` | Pacientes (crear/editar), agenda completa de la sede, check-in, consentimientos, registrar pagos, abrir/cerrar su turno | 10 % |
| `cajero` | Caja, pagos, turnos propios, CFDI | 10 % |
| `auditor` | Solo lectura de bitácora y reportes | — |

#### Matriz rol × permiso (sembrada en la migración `0009_permisos_y_roles`)

| Rol | Permisos |
|-----|----------|
| `administrador` | `identidad.usuario.leer`, `identidad.usuario.crear`, `identidad.usuario.editar`, `identidad.usuario.bloquear`, `identidad.rol.leer`, `identidad.rol.administrar`, `organizacion.sede.administrar`, `organizacion.recurso.administrar`, `organizacion.configuracion.administrar`, `catalogos.servicio.leer`, `catalogos.servicio.administrar`, `catalogos.precio.leer`, `catalogos.precio.administrar`, `catalogos.impuesto.administrar`, `medicos.medico.leer`, `medicos.medico.administrar`, `medicos.esquema_pago.leer`, `medicos.esquema_pago.administrar`, `agenda.horario.administrar`, `agenda.politica.administrar`, `notificaciones.plantilla.administrar`, `notificaciones.mensaje.leer`, `facturacion.emisor.administrar`, `facturacion.exportar`, `reportes.operativos.leer`, `reportes.financieros.leer`, `auditoria.evento.leer` |
| `director_medico` | `expediente.leer`, `expediente.leer_todos`, `expediente.documento.leer`, `expediente.exportar`, `pacientes.paciente.leer`, `pacientes.paciente.fusionar`, `pacientes.confidencialidad.administrar`, `identidad.acceso_emergencia.revisar`, `notificaciones.plantilla.administrar`, `reportes.clinicos.leer`, `auditoria.evento.leer` |
| `gerente_sede` | `pacientes.paciente.leer`, `agenda.cita.leer`, `agenda.cita.crear`, `agenda.cita.editar`, `agenda.cita.cancelar`, `agenda.cita.checkin`, `agenda.cita.sobrecupo`, `agenda.cita.leer_todas`, `agenda.no_show.condonar`, `caja.cargo.leer`, `caja.cargo.crear_manual`, `caja.cargo.cancelar`, `caja.pago.registrar`, `caja.pago.cancelar`, `caja.descuento.aplicar`, `caja.turno.abrir`, `caja.turno.cerrar`, `caja.turno.ver_todos`, `caja.tipo_cambio.capturar`, `caja.excepcion_checkin.autorizar`, `facturacion.cfdi.emitir`, `facturacion.cfdi.cancelar`, `facturacion.cfdi.leer`, `facturacion.global.emitir`, `notificaciones.mensaje.leer`, `reportes.operativos.leer`, `reportes.financieros.leer` |
| `medico` | `pacientes.paciente.leer`, `agenda.cita.leer`, `agenda.cita.editar`, `expediente.leer`, `expediente.nota.crear`, `expediente.nota.firmar`, `expediente.nota.cofirmar`, `expediente.signos.registrar`, `expediente.receta.crear`, `expediente.receta.firmar`, `expediente.orden.crear`, `expediente.documento.subir`, `expediente.documento.leer`, `expediente.nota.liberar_paciente`, `identidad.acceso_emergencia.solicitar`, `reportes.propios.leer` |
| `medico_pasante` | `pacientes.paciente.leer`, `agenda.cita.leer`, `agenda.cita.editar`, `expediente.leer`, `expediente.nota.crear`, `expediente.signos.registrar`, `expediente.receta.crear`, `expediente.orden.crear`, `expediente.documento.subir`, `expediente.documento.leer`, `expediente.nota.liberar_paciente`, `identidad.acceso_emergencia.solicitar`, `reportes.propios.leer` |
| `enfermeria` | `pacientes.paciente.leer`, `agenda.cita.leer`, `agenda.cita.leer_todas`, `expediente.leer`, `expediente.signos.registrar` |
| `recepcion` | `pacientes.paciente.leer`, `pacientes.paciente.crear`, `pacientes.paciente.editar`, `pacientes.consentimiento.registrar`, `agenda.cita.leer`, `agenda.cita.crear`, `agenda.cita.editar`, `agenda.cita.cancelar`, `agenda.cita.checkin`, `agenda.cita.leer_todas`, `caja.cargo.leer`, `caja.pago.registrar`, `caja.descuento.aplicar`, `caja.turno.abrir`, `caja.turno.cerrar`, `notificaciones.mensaje.leer` |
| `cajero` | `pacientes.paciente.leer`, `caja.cargo.leer`, `caja.cargo.crear_manual`, `caja.pago.registrar`, `caja.descuento.aplicar`, `caja.turno.abrir`, `caja.turno.cerrar`, `facturacion.cfdi.emitir`, `facturacion.cfdi.leer` |
| `auditor` | `auditoria.evento.leer`, `reportes.operativos.leer`, `reportes.financieros.leer` |

Matriz inicial propuesta en la tarea 2.2; ajustarla con CMP.

Un usuario puede tener varios roles (por ejemplo, el director médico también es `medico`). Los permisos se suman; el descuento máximo es el mayor entre sus roles.

## 5. Acceso clínico: relación de atención y confidencialidad

El guard `@AccesoClinico` resuelve el paciente al que pertenece el recurso y evalúa:

```mermaid
flowchart TD
    S[Petición sobre datos clínicos<br/>del paciente P] --> A{¿Tiene permiso<br/>expediente.leer?}
    A -- No --> X[403]
    A -- Sí --> N{Nivel de confidencialidad<br/>del paciente P}
    N -- normal --> R{¿Relación de atención?<br/>cita en ±12 meses, encuentro<br/>o autor de alguna nota}
    R -- Sí --> OK[Permitir + bitácora 'leer']
    R -- No --> T{¿expediente.leer_todos?}
    T -- Sí --> OK
    T -- No --> E{¿Acceso de emergencia<br/>vigente?}
    N -- restringido --> L{¿Médico tratante con relación<br/>o en acceso_autorizado?}
    L -- Sí --> OK
    L -- No --> E
    N -- personal --> P2{¿En acceso_autorizado<br/>o director médico?}
    P2 -- Sí --> OK
    P2 -- No --> E
    E -- Sí --> OK2[Permitir + bitácora<br/>'acceso_emergencia']
    E -- No --> X2[403 con opción de<br/>'Solicitar acceso de emergencia']
```

Además, a **nivel de nota**: una nota con `nivel_confidencialidad = restringido` (todas las de Psicología por defecto) solo la ven su autor, los médicos de la misma especialidad con relación de atención y el director médico. El resto del personal ve que existe un encuentro de "Atención confidencial", pero no su contenido.

**Datos clínicos por rol**: caja y recepción **nunca** reciben diagnósticos ni notas; sus endpoints devuelven DTOs sin campos clínicos (no basta con ocultarlos en la interfaz).

**Acceso de emergencia**: requiere un motivo de al menos 20 caracteres, dura 4 h, notifica al director médico, queda pendiente de revisión y aparece en el reporte de accesos.

## 6. Bitácora de auditoría

| Se registra | Ejemplos |
|-------------|----------|
| Autenticación | login, login fallido, logout, 2FA restablecido, sesión expirada |
| **Lectura clínica** | Abrir expediente, ver nota, descargar adjunto, imprimir, exportar |
| Escritura clínica | Crear, editar borrador, firmar, co-firmar, addendum, liberar al paciente |
| Finanzas | Cargo manual, descuento (con autorizador), cancelación, pago, corte, CFDI emitido/cancelado |
| Configuración | Cambios de precios, impuestos, políticas, roles, permisos, plantillas |
| Datos personales | Alta/edición de paciente, fusión, consentimiento, solicitud ARCO |

Implementación:
- `AuditoriaService.registrar()` escribe en la **misma transacción** que el cambio (si la transacción falla, no queda una bitácora falsa).
- Las lecturas se registran con un *interceptor* en los endpoints marcados con `@AuditarLectura('expediente')`.
- `antes` y `despues` guardan solo los campos modificados; nunca contraseñas, secretos TOTP ni tokens.
- **Sellado**: el job `auditoria.sellar` (cada 60 s en el worker) toma, por tenant y en orden de `id` (UUIDv7), hasta 1000 eventos sin sellar, les asigna `secuencia` consecutiva y calcula `hash = SHA-256(hash_previo || json_canonico(evento))` (hash inicial: 64 ceros; el JSON canónico ordena las claves, usa fechas ISO con ms y excluye `secuencia` y las columnas de sellado). Una fila sellada ya no se puede modificar (trigger) y `medic_app` no puede borrar.
- **Verificador**: `SelladoService.verificarCadena(tenantId)` recorre por `secuencia` y devuelve `ok` o la primera `secuencia` rota con motivo `hash` (contenido alterado), `hueco` (evento borrado) o `previo` (enlace incoherente). Script: `pnpm --filter @medic/api auditoria:verificar [slug]` (sin slug, todos los tenants; no imprime datos de eventos; sale con código 1 si hay una cadena rota). Límite conocido: borrar los últimos eventos sellados no se detecta hasta que haya un evento posterior; conviene anclar periódicamente el último hash fuera de la BD.
- **Eventos de autenticación implementados** (módulo `identidad`, misma transacción que el cambio): `login`, `login_fallido` (con cuenta inexistente: sin usuario y solo `{motivo: 'credenciales'}`, nunca el correo), `login_bloqueado`, `2fa_activado`, `2fa_verificado`, `2fa_fallido`, `logout`, `sede_cambiada`. Los fallos se persisten aunque la petición termine en error. Un login a un tenant inexistente no se registra (no hay tenant al que atribuirlo).
- `antes`/`despues` pasan por una lista negra recursiva (`contrasena*`, `password*`, `totp*`, `codigosRecuperacion*`, `token*`, `secreto*`).

## 7. Firma electrónica (resumen; ver ADR-005)

```mermaid
sequenceDiagram
    autonumber
    actor M as Médico
    participant API
    participant FIR as Módulo firma
    participant KMS
    participant TSA as TSA / PSC
    M->>API: Firmar nota (PIN)
    API->>API: Contenido canónico (JSON canónico) → SHA-256
    API->>FIR: firmar(hash, pin)
    FIR->>KMS: Desenvolver DEK
    FIR->>FIR: Derivar clave del PIN (Argon2id) → descifrar llave privada (en memoria)
    FIR->>FIR: Firma CMS (RSA-PSS / ECDSA P-256) + certificado
    FIR-->>API: firma_id (llave descartada de memoria)
    API->>API: Nota → firmada (misma transacción) + outbox firma.documento.firmado
    Note over API,TSA: Asíncrono (worker)
    API->>TSA: Solicitud de sello RFC 3161 / NOM-151 (por documento o lote)
    TSA-->>API: Token de sello → firma.sello_tiempo
```

- PIN de 6 dígitos o más; 5 intentos fallidos bloquean la firma (no la sesión) hasta que un administrador la desbloquee.
- Olvidar el PIN = revocar el certificado y emitir uno nuevo (la llave anterior no se puede recuperar, por diseño).
- Los PDFs firmados llevan un QR a `/verificar/{token}` que muestra firmante, cédula, fecha, hash y estado del sello (sin datos clínicos).

## 8. Protección de datos

| Medida | Detalle |
|--------|---------|
| Cifrado en tránsito | TLS 1.2+ en todo; TLS también entre la API y la BD/Redis administrados |
| Cifrado en reposo | Disco de la BD, respaldos y bucket cifrados por el proveedor (llaves administradas) |
| Cifrado de campos | Secreto TOTP, llaves de firma y credenciales de integraciones cifrados en la aplicación (AES-256-GCM, llave en KMS) |
| Archivos | Bucket privado; descargas mediante **URL firmadas de 5 min** generadas tras verificar el acceso clínico; cada descarga queda en bitácora |
| Logs | Logger con lista de campos a redactar (`password`, `pin`, `token`, `contenido`, `diagnostico`, `curp`, …); los logs nunca llevan cuerpos de petición clínicos |
| WhatsApp / correo | Solo avisos y enlaces; jamás diagnósticos, resultados ni nombres de estudios sensibles |
| Exportaciones | Excel/PDF con datos personales: permiso específico + bitácora + marca de agua con usuario y fecha |
| Ambientes | Desarrollo y pruebas solo con datos sintéticos; restaurar producción en otro ambiente requiere anonimizar |
| Dependencias | `pnpm audit`, Dependabot y escaneo de imágenes (Trivy) en CI |
| Encabezados | CSP estricta, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, sin `X-Powered-By` |
| Límite de peticiones | Login: 10/min por IP y 5/min por cuenta (tenant + correo); API general: 300/min por sesión; webhooks: por proveedor. Contadores en Redis con **ventana fija** de 60 s, evaluados antes de verificar la contraseña. Si Redis falla, el login falla cerrado |

## 9. Checklist de seguridad antes de producción

- [ ] Todas las tablas con `tenant_id` tienen RLS habilitado y forzado (prueba automatizada).
- [ ] Pruebas E2E de acceso: médico sin relación → 403; caja → DTO sin datos clínicos; pasante → no puede firmar en definitiva.
- [ ] La nota firmada no se puede modificar ni con SQL directo del rol `medic_app`.
- [ ] La cadena de la bitácora se verifica sin errores.
- [ ] Respaldo restaurado con éxito en un ambiente aislado.
- [ ] Pentest externo (o al menos OWASP ZAP + revisión con OWASP ASVS nivel 2).
- [ ] Aviso de privacidad actualizado con los encargados (nube, Meta, PAC, PSC, correo).
- [ ] Procedimiento de respuesta a incidentes y de notificación de vulneraciones documentado.
