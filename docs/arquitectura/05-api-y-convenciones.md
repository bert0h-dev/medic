# 05 · API y convenciones

## 1. Estilo

- **REST + JSON** bajo `/api/v1`. Documentación **OpenAPI 3.1** generada a partir de los esquemas Zod (`nestjs-zod`) y publicada en `/api/docs` (solo en desarrollo y pruebas).
- Recursos en **español, plural y kebab-case**: `/pacientes`, `/citas`, `/notas`, `/cargos-pendientes`.
- Propiedades JSON en **camelCase**: `fechaNacimiento`, `numeroExpediente`.
- Las acciones que no son CRUD van como subrecurso con verbo: `POST /citas/{id}/checkin`, `POST /notas/{id}/firmar`, `POST /turnos/{id}/cerrar`.
- El frontend consume la API con un cliente tipado basado en los **mismos esquemas Zod** de `packages/shared` (sin generar código).

## 2. Endpoints del MVP (mapa)

`GET /auth/yo` y `POST /auth/sede-activa` (body `{ sedeId }`) responden lo mismo: `{ usuario, sedeActiva: {id,codigo,nombre} | null, sedes: [{id,codigo,nombre}], roles, permisos, descuentoMaxPct }`; `permisos` va ordenado y `descuentoMaxPct` es un string decimal (`"20.00"`). `sedeActiva` es `null` mientras el usuario no elija sede; las rutas con `@RequierePermiso` responden entonces 403 `SEDE_ACTIVA_REQUERIDA`.

| Recurso | Endpoints principales |
|---------|-----------------------|
| Auth | `POST /auth/login`, `POST /auth/2fa/verificar`, `POST /auth/logout`, `GET /auth/yo`, `POST /auth/sede-activa`, `POST /auth/2fa/configurar` |
| Usuarios / roles | `GET/POST /usuarios`, `PATCH /usuarios/{id}`, `GET/POST /roles`, `PUT /roles/{id}/permisos` |
| Organización | `GET/POST /sedes`, `GET/POST /recursos`, `GET/PUT /sedes/{id}/configuracion` |
| Catálogos | `GET/POST /servicios`, `GET/POST /listas-precios`, `GET/POST /precios`, `GET /precios/resolver`, `GET /cie10?q=` |
| Pacientes | `GET /pacientes?q=`, `POST /pacientes`, `GET /pacientes/{id}`, `PATCH /pacientes/{id}`, `POST /pacientes/duplicados/verificar`, `POST /pacientes/{id}/fusionar`, `POST /pacientes/{id}/consentimientos` |
| Médicos | `GET/POST /medicos`, `GET/POST /medicos/{id}/horarios`, `POST /medicos/{id}/ausencias`, `GET/POST /medicos/{id}/esquemas-pago` |
| Agenda | `GET /disponibilidad`, `GET /citas?sede&fecha&medico`, `POST /citas`, `PATCH /citas/{id}`, `POST /citas/{id}/{confirmar,cancelar,reprogramar,checkin,no-asistio,retiro}`, `GET /tablero` + WebSocket `/ws/tablero` |
| Expediente | `GET /pacientes/{id}/expediente/resumen`, `GET /pacientes/{id}/expediente/linea-tiempo`, `POST /encuentros/{id}/notas`, `PUT /notas/{id}`, `POST /notas/{id}/{firmar,cofirmar,rechazar,addendum,liberar}`, `POST /encuentros/{id}/signos`, `POST /encuentros/{id}/diagnosticos`, `POST /encuentros/{id}/recetas`, `POST /recetas/{id}/firmar`, `GET /recetas/{id}/pdf`, `POST /encuentros/{id}/ordenes`, `POST /pacientes/{id}/documentos` |
| Plantillas | `GET /plantillas?especialidad`, `POST /plantillas`, `POST /plantillas/{id}/publicar` |
| Firma | `POST /firma/pin`, `GET /verificar/{token}` (público, sin datos clínicos) |
| Caja | `GET /pacientes/{id}/cargos-pendientes`, `POST /cargos` (manual), `POST /cargos/{id}/{descuento,cancelar,condonar}`, `POST /pagos`, `POST /pagos/{id}/cancelar`, `POST /anticipos`, `POST /turnos`, `POST /turnos/{id}/cerrar`, `GET /turnos/{id}/corte`, `GET/POST /tipos-cambio` |
| Facturación | `POST /cfdi`, `GET /cfdi/{id}`, `POST /cfdi/{id}/cancelar`, `POST /cfdi/global`, `GET /exportaciones/contables?periodo` |
| Notificaciones | `GET /mensajes?paciente`, `GET/PUT /plantillas-mensaje` |
| Reportes | `GET /reportes/{codigo}?filtros` (JSON), `GET /reportes/{codigo}.xlsx` |
| Auditoría | `GET /auditoria/eventos?paciente&usuario&desde&hasta` |
| Webhooks | `POST /webhooks/whatsapp`, `GET /webhooks/whatsapp` (verificación), `POST /webhooks/facturama` |
| Salud | `GET /salud/vivo`, `GET /salud/listo` |

### 2.1 Administración de sedes y catálogos (3.5)

Toda escritura va en una transacción con su evento de auditoría (`antes`/`despues` solo con lo que cambió). Nada se borra: `activa`/`activo` o cierre de vigencia. Montos como string decimal; fechas de vigencia como día civil `YYYY-MM-DD` (extremos inclusivos). Esquemas Zod en `packages/shared` (`admin-organizacion.ts`, `admin-catalogos.ts`). Las violaciones de unicidad salen como 409 `CONFLICTO`; las de no traslape (EXCLUDE), como 409 `VIGENCIA_TRASLAPADA`; otros 409 específicos: `SEDE_UNICA_ACTIVA`, `MONEDA_CON_PRECIOS`, `VIGENCIA_YA_CERRADA`, `LISTA_DEFAULT_INACTIVA`; referencias inexistentes o de otro tenant, 400 `VALIDACION`.

| Endpoint | Permiso | Notas |
|----------|---------|-------|
| `GET/POST /sedes`, `GET/PATCH /sedes/{id}` | `organizacion.sede.administrar` | zona horaria IANA validada; el GET lista también las inactivas |
| `POST /sedes/{id}/activar`, `/desactivar` | `organizacion.sede.administrar` | no se desactiva la última sede activa (409); invalida los permisos en caché de todo el tenant |
| `GET/POST /sedes/{sedeId}/areas`, `PATCH .../areas/{id}` | `organizacion.recurso.administrar` | nombre único por sede; las áreas no tienen `activo` |
| `GET/POST /sedes/{sedeId}/recursos`, `PATCH .../recursos/{id}` | `organizacion.recurso.administrar` | `tipo` consultorio/equipo/sala; el área debe ser de la misma sede; `activo` por PATCH |
| `GET/POST /catalogos/especialidades`, `PATCH .../{id}` | `catalogos.servicio.leer` / `.administrar` | sin `activo` (la tabla no lo tiene) |
| `GET /catalogos/servicios[?activo=]`, `POST`, `PATCH .../{id}`, `POST .../{id}/activar\|desactivar` | `catalogos.servicio.leer` / `.administrar` | el código no cambia |
| `GET/POST /catalogos/listas-precio`, `PATCH .../{id}`, `POST .../{id}/default` | `catalogos.precio.leer` / `.administrar` | no cambia la moneda si ya tiene precios (409); `default` es único por tenant y atómico |
| `GET /catalogos/precios?listaPrecioId&servicioId&vigentesEn`, `POST` | `catalogos.precio.leer` / `.administrar` | traslape = 409 |
| `POST /catalogos/precios/{id}/cerrar {hasta}` | `catalogos.precio.administrar` | solo vigencias abiertas; `hasta >= desde` |
| `POST /catalogos/precios/cambiar {precioId, monto, desde}` | `catalogos.precio.administrar` | cierra el vigente el día anterior a `desde` y crea el nuevo, en una transacción; `desde` debe ser posterior al inicio del vigente |
| `GET/POST /catalogos/tasas-impuesto`, `POST .../{id}/cerrar {hasta}` | `catalogos.impuesto.administrar` | mismo manejo de traslape y cierre |

`configuracion_sede` (clave/valor libre) no tiene claves definidas todavía: sus endpoints (`GET/PATCH /sedes/{id}/configuracion`) se agregan cuando exista la primera clave.

### 2.2 Administración de usuarios y roles (3.5)

Mismas reglas de escritura que §2.1 (transacción + auditoría; nunca contraseñas, hashes ni secretos en la bitácora). Esquemas Zod en `packages/shared/src/usuarios.ts`. Reglas de seguridad (contraseña temporal, política, anti-escalada): `03-seguridad-y-acceso.md` §2.1.

| Endpoint | Permiso | Notas |
|----------|---------|-------|
| `GET /usuarios?q&estado&limite&cursor` | `identidad.usuario.leer` | paginado por cursor (§4, orden de alta); incluye roles (rol + sede, `sedeId: null` = todas), `estado`, `totpActivo`, `ultimoAccesoEn` |
| `GET /usuarios/{id}` | `identidad.usuario.leer` | |
| `POST /usuarios` | `identidad.usuario.crear` | `{nombre, apellidos, email, idioma, roles:[{rolId, sedeId\|null}]}` -> 201 con `contrasenaTemporal` (única vez); correo repetido: 409 `USUARIO_EMAIL_DUPLICADO` |
| `PATCH /usuarios/{id}` | `identidad.usuario.editar` | nombre, apellidos, idioma |
| `PUT /usuarios/{id}/roles` | `identidad.usuario.editar` | reemplaza las asignaciones; rol o sede inexistentes o de otro tenant: 422; 403 `ESCALADA_DE_PRIVILEGIOS` (solo roles del tenant); 409 `AUTOGESTION_NO_PERMITIDA` (id propio) |
| `POST /usuarios/{id}/bloquear`, `/desbloquear` | `identidad.usuario.bloquear` | bloquear revoca sesiones; no sobre uno mismo (409) |
| `POST /usuarios/{id}/restablecer-contrasena` | `identidad.usuario.editar` | devuelve la nueva `contrasenaTemporal` (única vez) |
| `POST /usuarios/{id}/restablecer-2fa` | `identidad.usuario.editar` | |
| `POST /auth/contrasena` | sesión (pendiente o completa) | `{actual, nueva}` -> `{pasoPendiente}`; el login añade `pasoPendiente: 'cambiar_contrasena' \| 'configurar_2fa' \| 'verificar_2fa'` |
| `GET /permisos` | `identidad.rol.leer` | catálogo: módulo, código, descripción |
| `GET /roles` | `identidad.rol.leer` | sistema + del tenant, con `permisos` y `esSistema` |
| `POST /roles`, `PATCH /roles/{id}` | `identidad.rol.administrar` | `{codigo, nombre, descuentoMaxPct (string), inactividadMin, permisos[]}`; el código no cambia; los de sistema: 409 `ROL_DE_SISTEMA`; código repetido (también frente a los de sistema): 409 `ROL_CODIGO_DUPLICADO` |

## 3. Errores (RFC 9457 · problem+json)

```json
{
  "type": "https://cmp.local/errores/cita-empalmada",
  "title": "La cita se empalma con otra",
  "status": 409,
  "codigo": "CITA_EMPALMADA",
  "detail": "El Dr. Pérez ya tiene una cita de 10:00 a 10:20.",
  "instance": "/api/v1/citas",
  "errores": [{ "campo": "inicio", "codigo": "EMPALME" }],
  "traceId": "01J..."
}
```

**Login en dos pasos.** `POST /auth/login` responde 200 `{ usuario, segundoFactor: 'configurar' | 'verificar' }` y fija una cookie de sesión *pendiente*: solo sirve para `POST /auth/2fa/configurar`, `POST /auth/2fa/verificar` y `POST /auth/logout`; el resto responde 403 `SEGUNDO_FACTOR_REQUERIDO`. `configurar` (200) devuelve `{ uri }` (otpauth, para el QR); `verificar` recibe `{ codigo }` (TOTP o código de recuperación), responde `{ usuario }` y **rota la cookie**. Al activar el 2FA añade `codigosRecuperacion` (10, una sola vez); si se usó uno de recuperación añade `codigosRestantes`. Código incorrecto: 401 `CODIGO_INVALIDO`; cuenta bloqueada: 423; más de 5 intentos por minuto en una sesión: 429.

| HTTP | Uso |
|------|-----|
| 400 | Validación (Zod): `errores[]` por campo |
| 401 | Sin sesión o sesión expirada |
| 403 | Sin permiso o sin acceso clínico (`ACCESO_CLINICO_DENEGADO` permite ofrecer "acceso de emergencia"); `SEGUNDO_FACTOR_REQUERIDO` si la sesión aún no completó el 2FA |
| 404 | No existe **o** no es visible para el usuario (no se revela la existencia) |
| 409 | Conflictos: empalme, versión obsoleta (`VERSION_OBSOLETA`), estado inválido (`TRANSICION_INVALIDA`), nota firmada |
| 422 | Regla de negocio: `DESCUENTO_EXCEDE_LIMITE`, `PAGO_INSUFICIENTE`, `PIN_INCORRECTO` |
| 429 | Límite de peticiones |
| 5xx | Error interno: mensaje genérico + `traceId` (el detalle va a Sentry, no al cliente) |

Los mensajes `title` y `detail` se traducen según el idioma del usuario; el `codigo` es estable y es lo que usa el frontend.

## 4. Paginación, filtros y orden

- **Por cursor** en listas que crecen (`/citas`, `/auditoria/eventos`, `/pacientes`): `?limite=50&cursor=…` → `{ datos: [...], siguienteCursor: "..." | null }`. El cursor es opaco (UUIDv7 + campo de orden, codificado en base64url).
- Por página (`?pagina=&porPagina=`) solo en catálogos pequeños.
- Filtros como parámetros explícitos (`?sedeId=&desde=&hasta=&estado=agendada,confirmada`); orden con `?orden=-inicio`.
- Límite máximo de 200 por página.

## 5. Concurrencia e idempotencia

| Mecanismo | Dónde | Cómo |
|-----------|-------|------|
| **Concurrencia optimista** | Toda edición (`PATCH`/`PUT`) de entidades con `version` | El cliente envía `version`; si no coincide → 409 `VERSION_OBSOLETA` y el frontend ofrece recargar |
| **Idempotency-Key** | `POST /pagos`, `/anticipos`, `/cfdi`, `/citas`, `/notas/{id}/firmar` | Encabezado obligatorio (UUID generado por el cliente). Misma llave + mismo cuerpo → se devuelve la respuesta guardada; misma llave + otro cuerpo → 422. Vigencia: 24 h |
| **Handlers de eventos** | Worker | `outbox_consumo (evento_id, handler)` |
| **Integraciones** | Facturama, TSA | Se envía `cfdi.id` / `firma.id` como referencia idempotente; antes de reintentar se consulta el estado |

## 6. Tipos de datos en la API

| Tipo | Representación | Ejemplo |
|------|----------------|---------|
| Dinero | Objeto con **string** decimal | `{ "monto": "1250.00", "moneda": "MXN" }` |
| Tipo de cambio | String | `"17.250000"` |
| Instante | ISO 8601 con zona | `"2026-12-15T17:30:00Z"` (el frontend lo muestra en la zona de la sede) |
| Fecha civil | `YYYY-MM-DD` | `"1985-04-12"` |
| Hora civil | `HH:mm` | `"09:00"` (horarios) |
| Teléfono | E.164 | `"+526641234567"`, `"+16195550123"` |
| IDs | UUIDv7 string | — |
| Enumeraciones | Strings en `snake_case` | `"pendiente_cofirma"` |

Nunca se usan `number` para dinero, ni fechas sin zona para instantes.

Implementación en `@medic/shared`: `Dinero` (`decimal.js`, redondeo bancario a 2 decimales por línea, 6 decimales intermedios al convertir), `esquemaMonto` (string con hasta 2 decimales), `esquemaTipoCambio` (hasta 6) y `esquemaDinero`. El tipo de cambio es MXN por 1 USD. Los instantes se serializan en ISO UTC y los días de agenda se consultan con `rangoDelDia(fecha, zona)` = `[desde, hasta)` en UTC. Los mensajes de error viven en `@medic/i18n` (namespace `errores`, claves = códigos de error).

## 7. Tiempo real

- Un *gateway* de WebSocket (Socket.IO) para el **tablero del día**, la cola del médico y los avisos internos (co-firma pendiente).
- Salas por `tenant:sede` y `usuario:{id}`; la conexión se autentica con la cookie de sesión.
- Los eventos de WebSocket los emite el worker tras procesar el outbox (a través del adaptador de Redis de Socket.IO), así se emiten solo los cambios confirmados.
- Los mensajes llevan solo IDs y estados; el cliente vuelve a consultar los detalles con REST (se mantiene el control de acceso).

## 8. Webhooks entrantes

| Proveedor | Verificación | Procesamiento |
|-----------|--------------|---------------|
| WhatsApp (Meta) | `X-Hub-Signature-256` (HMAC-SHA256 con el *app secret*) + reto de verificación en `GET` | Se guarda crudo en `webhook_entrante`, se responde 200 en < 1 s y el worker lo procesa |
| Facturama | Token secreto en el encabezado + lista de IPs (si el proveedor la publica) | Igual |

## 9. Versionado

- `/api/v1` mientras no existan clientes externos. Los cambios compatibles (campos nuevos) no cambian de versión.
- Cuando exista el portal o una app móvil, los cambios que rompan compatibilidad requieren `/api/v2` o mantener ambos campos durante una transición.

## 10. Convenciones del frontend (resumen)

- Rutas con **TanStack Router** (tipadas); datos del servidor con **TanStack Query** (caché, reintentos, invalidación por WebSocket).
- Formularios con **React Hook Form + Zod** (el mismo esquema que valida la API).
- Formularios clínicos: render dinámico desde el `esquema`/`ui_esquema` de la plantilla (ADR-008).
- Estado global mínimo (sesión, sede activa, idioma) con un contexto de React; nada de Redux.
- Diseño para teclado en recepción (atajos: `/` buscar paciente, `N` nueva cita) y para tableta en el consultorio.
- i18n con `i18next`; la interfaz del personal arranca en español con los textos externalizados desde el día 1.
