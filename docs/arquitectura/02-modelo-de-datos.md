# 02 · Modelo de datos (MVP)

> Contrato del esquema para Fase 0 + Fase 1. El esquema real vive en las migraciones de Drizzle; si divergen, manda la migración y se actualiza este documento en el mismo PR.

## 1. Convenciones generales

| Tema | Regla |
|------|-------|
| Motor | PostgreSQL 18 (la misma versión mayor en Neon, CI y producción; ADR-010). Extensiones: `pg_trgm`, `unaccent`, `btree_gist`, `pgcrypto`, `citext` |
| Esquemas | Uno por módulo (`identidad`, `organizacion`, `catalogos`, `pacientes`, `medicos`, `agenda`, `expediente`, `firma`, `caja`, `facturacion`, `notificaciones`, `auditoria`, `plataforma`, `reportes`) |
| Nombres | `snake_case`, en español, singular para tablas (`paciente`), sin acentos ni ñ (`anio`, `nino`) |
| Llave primaria | `id uuid` **UUIDv7** generado en la aplicación (ordenable por tiempo, no enumerable) |
| Tenant | `tenant_id uuid not null` en **toda** tabla de negocio, primera columna de índices compuestos, con RLS (ver §3) |
| Sede | `sede_id uuid` en tablas operativas (citas, cargos, turnos, encuentros) |
| Folios legibles | Campo `folio text` generado con `plataforma.folio_secuencia` (p. ej. `EXP-000123`, `CIT-RS-2026-000045`), único por tenant |
| Auditoría de fila | `creado_en timestamptz default now()`, `creado_por uuid`, `actualizado_en`, `actualizado_por` |
| Concurrencia optimista | `version int not null default 1` en entidades editables; `UPDATE … WHERE id = $1 AND version = $2` |
| Borrado | **Lógico**: `eliminado_en timestamptz`; nunca `DELETE` en datos clínicos ni financieros |
| Fechas | `timestamptz` para instantes (UTC); `date` para fechas civiles (nacimiento); la zona horaria es de la **sede** |
| Dinero | `numeric(14,2)` + `moneda char(3)` (`MXN`/`USD`); tipo de cambio `numeric(18,6)`; porcentajes `numeric(5,2)` |
| Enumeraciones | `text` + `CHECK (col IN (...))` (más fácil de migrar que los tipos `enum` de PostgreSQL) |
| JSON | `jsonb` solo para contenido semiestructurado (contenido de notas, snapshots fiscales, configuración) |
| Catálogos globales | Sin `tenant_id` ni RLS, de solo lectura para el rol de la aplicación (CIE-10, SAT, códigos postales) |

## 2. Diagrama entidad-relación (núcleo del MVP)

```mermaid
erDiagram
    TENANT ||--o{ SEDE : tiene
    SEDE ||--o{ RECURSO : "consultorios"
    USUARIO ||--o{ USUARIO_ROL : ""
    ROL ||--o{ USUARIO_ROL : ""
    USUARIO |o--o| MEDICO : "es"
    MEDICO ||--o{ HORARIO : ""
    MEDICO ||--o{ ESQUEMA_PAGO : ""
    MEDICO |o--o| EMISOR : "factura como"

    PACIENTE ||--o{ IDENTIFICADOR : ""
    PACIENTE ||--o{ CONSENTIMIENTO : ""
    PACIENTE ||--o{ CITA : ""
    MEDICO ||--o{ CITA : ""
    RECURSO ||--o{ CITA : ""
    SERVICIO ||--o{ CITA : ""

    CITA |o--o| ENCUENTRO : "al pasar a sala"
    PACIENTE ||--o{ ENCUENTRO : ""
    ENCUENTRO ||--o{ NOTA : ""
    ENCUENTRO ||--o{ SIGNOS_VITALES : ""
    ENCUENTRO ||--o{ DIAGNOSTICO : ""
    ENCUENTRO ||--o{ RECETA : ""
    ENCUENTRO ||--o{ ORDEN : ""
    NOTA ||--o{ FIRMA : "autor + co-firmante"
    PLANTILLA ||--o{ NOTA : ""
    CERTIFICADO ||--o{ FIRMA : ""

    PACIENTE ||--o{ CUENTA : ""
    CUENTA ||--o{ CARGO : ""
    CARGO }o--|| EMISOR : ""
    PAGO ||--o{ PAGO_FORMA : ""
    PAGO ||--o{ APLICACION_PAGO : ""
    CARGO ||--o{ APLICACION_PAGO : ""
    TURNO ||--o{ PAGO : ""
    CFDI ||--o{ CFDI_CONCEPTO : ""
    CARGO ||--o{ CFDI_CONCEPTO : ""
    EMISOR ||--o{ CFDI : ""
```

## 3. Multi-tenant con RLS

```sql
-- Roles
CREATE ROLE medic_owner  NOLOGIN;                 -- dueño de las tablas; usado solo en migraciones
CREATE ROLE medic_app    LOGIN NOBYPASSRLS;       -- la aplicación (api y worker)
CREATE ROLE medic_report LOGIN NOBYPASSRLS;       -- réplica de lectura / reportes (opcional)

-- Patrón para cada tabla de negocio
ALTER TABLE pacientes.paciente ENABLE ROW LEVEL SECURITY;
ALTER TABLE pacientes.paciente FORCE  ROW LEVEL SECURITY;

CREATE POLICY aislamiento ON pacientes.paciente
  USING      (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
```

- Cada petición/job abre una transacción y ejecuta `SELECT set_config('app.tenant_id', $1, true)` (local a la transacción). Sin ese valor, `current_setting(..., true)` devuelve `NULL` y **no se ve ninguna fila**: falla de forma segura. El `nullif` cubre las conexiones reutilizadas, donde el parámetro queda en `''` tras una transacción y `''::uuid` fallaría.
- Una migración de verificación en CI falla si existe una tabla con columna `tenant_id` sin RLS habilitado y forzado.
- La operación de plataforma entre tenants (fase SaaS) usará un rol separado `medic_platform` con `BYPASSRLS`, nunca la aplicación normal.

## 4. Tablas por esquema

> Se omiten en cada tabla las columnas comunes: `id`, `tenant_id`, `creado_en/por`, `actualizado_en/por`, `version`, `eliminado_en`.

### 4.1 `plataforma`

| Tabla | Columnas clave | Notas |
|-------|----------------|-------|
| `outbox` | `tipo`, `version`, `sede_id`, `actor_id`, `datos jsonb`, `ocurrido_en`, `disponible_en`, `intentos`, `ultimo_error`, `procesado_en`, `fallido_en` | Índice parcial `(tenant_id, disponible_en) WHERE procesado_en IS NULL AND fallido_en IS NULL`. Lectura con `FOR UPDATE SKIP LOCKED`. La app no borra (sin DELETE) |
| `outbox_consumo` | `evento_id`, `handler`, `tenant_id`, `procesado_en` | Solo SELECT/INSERT para la app. PK (`evento_id`, `handler`): idempotencia por *handler* |
| `folio_secuencia` | `sede_id` (nullable), `tipo`, `anio` (nullable), `ultimo bigint` | PK compuesta; `UPDATE … SET ultimo = ultimo + 1 RETURNING ultimo` dentro de la transacción |
| `archivo` | `bucket`, `llave`, `nombre_original`, `mime`, `tamano`, `sha256`, `clasificacion`, `entidad_tipo`, `entidad_id`, `paciente_id` | Metadatos de todo objeto en S3; el binario nunca va en la BD |
| `idempotencia` | `llave`, `usuario_id`, `ruta`, `hash_peticion`, `respuesta jsonb`, `codigo_http`, `expira_en` | Para `POST` con `Idempotency-Key` |

### 4.2 `organizacion`

| Tabla | Columnas clave | Notas |
|-------|----------------|-------|
| `tenant` | `nombre`, `slug` (único), `estado` (`activo`, `suspendido`), `configuracion jsonb` | Sin `tenant_id` (la fila *es* el tenant); política `aislamiento` sobre `id`, más `resolver_slug` (solo SELECT, por `app.tenant_slug`) para resolver el tenant en el login (ADR-011) |
| `sede` | `nombre`, `codigo` (p. ej. `RS`, `ZR`), `zona_horaria` (IANA, `America/Tijuana`), `moneda_base`, `direccion jsonb`, `clues`, `telefono`, `activa` | La sede define zona horaria e impuestos. Único (`tenant_id`, `codigo`); `moneda_base` en (`MXN`, `USD`) |
| `area` | `sede_id`, `nombre`, `tipo` (`consulta`, `laboratorio`, `imagen`, `farmacia`, `administracion`), `centro_costos` | Único (`tenant_id`, `sede_id`, `nombre`) y (`id`, `sede_id`) para la FK compuesta de `recurso` |
| `recurso` | `sede_id`, `area_id`, `tipo` (`consultorio`, `equipo`, `sala`), `nombre`, `activo` | Agendable. FK compuesta (`area_id`, `sede_id`) → `area`: el área es de la misma sede. Único (`tenant_id`, `sede_id`, `nombre`) |
| `configuracion_sede` | `sede_id`, `clave`, `valor jsonb` | Recordatorios (horas), tolerancia de no-show, no-show automático, etc. Único (`tenant_id`, `sede_id`, `clave`) |

### 4.3 `identidad`

`creado_por`/`actualizado_por` no llevan FK a `usuario`, para no acoplar cada módulo a las tablas internas de identidad.

| Tabla | Columnas clave | Notas |
|-------|----------------|-------|
| `usuario` | `email citext`, `nombre`, `apellidos`, `telefono`, `password_hash` (Argon2id), `totp_secreto_cifrado bytea`, `totp_ultimo_paso bigint` (último paso TOTP aceptado, anti-replay), `totp_activo`, `codigos_recuperacion_hash text[]` (SHA-256 hex, se quita el código al usarlo), `idioma`, `estado` (`activo`, `bloqueado`, `baja`), `intentos_fallidos`, `bloqueado_hasta`, `ultimo_acceso_en`, `pin_firma_hash` | `UNIQUE (tenant_id, email)` |
| `sesion` | `usuario_id`, `token_hash` (SHA-256), `creada_en`, `ultima_actividad_en`, `expira_en`, `ip inet`, `user_agent`, `revocada_en`, `segundo_factor_en` (null hasta verificar el TOTP: sesión pendiente), `sede_activa_id` | También en Redis para validación rápida; la BD es la fuente de verdad. Políticas: `aislamiento` y `resolver_token` (solo SELECT, por `app.token_hash`, ADR-011) |
| `permiso` | `codigo` (`expediente.nota.firmar`), `modulo`, `descripcion` | **Global** (sin tenant, sin RLS): catálogo sembrado por migración; `medic_app` solo tiene SELECT (`REVOKE` de escritura) |
| `rol` | `tenant_id` (nullable), `nombre`, `codigo`, `descuento_max_pct numeric(5,2)`, `inactividad_min integer` (default 15, CHECK > 0; 30 en `administrador` y `auditor`) | `tenant_id` null = rol de sistema (reemplaza a `es_sistema`). Único (`tenant_id`, `codigo`) con NULLS NOT DISTINCT. Políticas: `lectura` (sistema + propios) y `aislamiento` (escritura solo de lo propio); el tenant puede crear más roles |
| `rol_permiso` | `tenant_id` (nullable, igual al de su rol), `rol_id`, `permiso_codigo` | Mismas políticas que `rol` (el `tenant_id` evita el join en la RLS) |
| `usuario_rol` | `usuario_id`, `rol_id`, `sede_id` (null = todas) | Un usuario puede tener varios roles, por sede |
| `acceso_emergencia` | `usuario_id`, `paciente_id`, `motivo`, `inicio`, `expira_en`, `revisado_por`, `revisado_en`, `dictamen` | "Romper el cristal": 4 h por defecto; notifica al director médico. **Pendiente**: requiere `pacientes`; se crea después |

### 4.4 `catalogos`

| Tabla | Columnas clave | Notas |
|-------|----------------|-------|
| `especialidad` | `codigo`, `nombre_es`, `nombre_en`, `confidencial_por_defecto bool` | Psicología → `true` |
| `servicio` | `codigo`, `nombre_es`, `nombre_en`, `tipo` (`consulta`, `procedimiento`, `estudio_lab`, `estudio_imagen`, `paquete`, `cargo_no_show`, `otro`), `especialidad_id`, `area_tipo`, `duracion_min`, `agendable`, `clave_prod_serv_sat`, `clave_unidad_sat`, `objeto_impuesto`, `categoria_fiscal` (`servicio_medico`, `insumo`, `medicamento`, …), `emisor_por_defecto` (`centro`, `medico`), `activo` | |
| `lista_precio` | `codigo`, `nombre`, `moneda`, `es_default`, `activa` | P. ej. "Público MXN", "Público USD" |
| `precio` | `lista_precio_id`, `servicio_id`, `medico_id` (null), `sede_id` (null), `monto`, `vigente_desde`, `vigente_hasta` | Resolución: gana el más específico (médico+sede > médico > sede > general) vigente en la fecha. Vigencia en días civiles con ambos extremos **inclusivos** (`vigente_hasta` null = abierta; `CHECK hasta >= desde`). `EXCLUDE USING gist` sobre `(tenant_id, lista_precio_id, servicio_id, coalesce(medico_id, uuid nulo), coalesce(sede_id, uuid nulo), daterange(vigente_desde, vigente_hasta, '[]'))`: el `coalesce` hace que los NULL también choquen. `medico_id` sin FK hasta que exista `medicos.medico`. `monto numeric(12,2) >= 0` |
| `tasa_impuesto` | `sede_id` (null = todas), `categoria_fiscal`, `impuesto` (`IVA`), `tipo_factor` (`Tasa`, `Exento`), `tasa numeric(7,6)`, `vigente_desde`, `vigente_hasta` | Permite 0 %, 8 % fronterizo, 16 % y exento por sede. `tasa` es fracción (`0.080000` = 8 %). `CHECK`: `Exento` ⇒ `tasa` null; `Tasa` ⇒ `tasa` en [0, 1] (el 0 % es `Tasa`, no `Exento`). Mismo `EXCLUDE` con `(tenant_id, coalesce(sede_id, uuid nulo), categoria_fiscal, impuesto, daterange)`; la tasa de la sede gana sobre la general. Los grants de `medic_app` no incluyen DELETE en `catalogos`: se desactiva (`activo`/`activa`) o se cierra la vigencia |
| `cie10` | `codigo`, `descripcion_es`, `descripcion_en`, `capitulo`, `notificacion_obligatoria`, `vector tsvector` | **Global**. Índice GIN `pg_trgm` |
| `sat_*` | `sat_clave_prod_serv`, `sat_clave_unidad`, `sat_regimen_fiscal`, `sat_uso_cfdi`, `sat_forma_pago`, `sat_motivo_cancelacion` | **Globales** |
| `codigo_postal` | `cp`, `asentamiento`, `municipio`, `estado` | **Global** (SEPOMEX) |

### 4.5 `pacientes`

| Tabla | Columnas clave | Notas |
|-------|----------------|-------|
| `paciente` | `numero_expediente` (folio), `nombres`, `apellido_paterno`, `apellido_materno`, `fecha_nacimiento date`, `sexo` (`M`, `F`, `X`), `genero`, `idioma` (`es`, `en`), `telefono_e164`, `email`, `canal_preferido` (`whatsapp`, `email`), `lista_precio_id`, `nivel_confidencialidad` (`normal`, `restringido`, `personal`), `es_personal_centro`, `tipo_sangre`, `foto_archivo_id`, `sociodemograficos jsonb`, `fusionado_en_id`, `activo`, `busqueda tsvector` (generada) | Compartido entre sedes del tenant. Índices trigram sobre nombre completo normalizado (`unaccent(lower(...))`), teléfono y número de expediente |
| `identificador` | `paciente_id`, `tipo` (`CURP`, `RFC`, `PASAPORTE`, `LICENCIA_EXT`, `NSS`, `OTRO`), `valor`, `pais` (ISO-3166) | `UNIQUE (tenant_id, tipo, valor)` → detección de duplicados |
| `contacto` | `paciente_id`, `tipo` (`responsable`, `emergencia`), `nombre`, `parentesco`, `telefono_e164`, `es_tutor_legal` | |
| `direccion` | `paciente_id`, `pais`, `cp`, `estado`, `municipio`, `colonia`, `calle`, `linea2` | Admite dirección de EE. UU. |
| `datos_fiscales` | `paciente_id`, `rfc`, `razon_social`, `regimen_fiscal`, `cp_fiscal`, `uso_cfdi`, `es_default` | Un paciente puede facturar a varios RFC |
| `consentimiento` | `paciente_id`, `tipo` (`aviso_privacidad`, `datos_sensibles`, `comunicaciones`, `marketing`), `version_documento`, `aceptado bool`, `fecha`, `medio` (`firma_tableta`, `casilla`, `papel_escaneado`), `evidencia_archivo_id`, `revocado_en` | Historial (no se sobrescribe) |
| `acceso_autorizado` | `paciente_id`, `usuario_id`, `otorgado_por`, `motivo`, `vigente_hasta` | Lista explícita para expedientes `restringido`/`personal` |
| `fusion` | `origen_id`, `destino_id`, `realizada_por`, `motivo`, `detalle jsonb` | Bitácora de fusiones |

### 4.6 `medicos`

| Tabla | Columnas clave | Notas |
|-------|----------------|-------|
| `medico` | `usuario_id` (unique, null para referentes), `tipo_relacion` (`empleado`, `externo`, `referente`), `es_pasante`, `supervisor_por_defecto_id`, `nombre_para_impresion`, `firma_autografa_archivo_id`, `perfil_publico jsonb`, `emisor_id` (→ `facturacion.emisor`), `activo` | El pasante necesita co-firma |
| `cedula` | `medico_id`, `tipo` (`profesional`, `especialidad`), `numero`, `institucion`, `especialidad_id`, `verificada_en` | |
| `medico_especialidad` | `medico_id`, `especialidad_id`, `es_principal` | |
| `esquema_pago` | `medico_id`, `tipo` (`nomina`, `porcentaje`, `renta_mas_porcentaje`, `honorario_por_acto`), `porcentaje_medico numeric(5,2)`, `renta_mensual`, `moneda`, `vigente_desde`, `vigente_hasta`, `reglas jsonb` (excepciones por servicio) | Se usa para calcular la partición del cargo desde el MVP; las liquidaciones van en la fase 2 |

### 4.7 `agenda`

| Tabla | Columnas clave | Notas |
|-------|----------------|-------|
| `horario` | `medico_id`, `sede_id`, `recurso_id`, `dia_semana` (1–7), `hora_inicio time`, `hora_fin time`, `modo` (`abierta`, `recepcion`, `referidos`, `lista_espera`), `servicios_permitidos uuid[]`, `vigente_desde`, `vigente_hasta` | Horas civiles en la zona de la sede (correcto con el cambio de horario) |
| `ausencia` | `medico_id`, `inicio`, `fin`, `motivo` (`vacaciones`, `congreso`, `incapacidad`, `otro`) | Al crearla se listan las citas afectadas para reprogramar |
| `bloqueo` | `recurso_id` o `medico_id`, `inicio`, `fin`, `motivo` | |
| `politica_inasistencia` | `especialidad_id` (null), `medico_id` (null), `horas_minimas_cancelacion`, `porcentaje_cargo`, `aplica_cancelacion_tardia`, `tolerancia_min`, `vigente_desde` | Resolución: médico > especialidad > default del tenant |
| `cita` | `folio`, `sede_id`, `paciente_id`, `medico_id`, `recurso_id`, `servicio_id`, `tipo` (`primera_vez`, `subsecuente`, `procedimiento`, `videoconsulta`), `inicio timestamptz`, `fin timestamptz`, `estado`, `origen` (`recepcion`, `telefono`, `whatsapp`, `portal`), `sobrecupo bool`, `es_walk_in`, `motivo_consulta`, `cancelada_por` (`paciente`, `centro`), `motivo_cancelacion`, `cita_origen_id` (reprogramación), `encuentro_id`, `llegada_en`, `en_sala_en`, `atencion_inicio_en`, `atencion_fin_en`, `confirmada_en` | Ver restricciones abajo |
| `cita_evento` | `cita_id`, `estado_anterior`, `estado_nuevo`, `actor_id`, `motivo`, `ocurrido_en` | Historial de estados (para tiempos de espera e indicadores) |

**Estados de cita**: `agendada`, `confirmada`, `llegada` (pendiente de pago), `en_sala`, `en_atencion`, `atendida`, `cancelada`, `no_asistio`, `reprogramada`, `se_retiro`.

```sql
-- Nadie puede tener dos citas activas empalmadas: ni el médico ni el consultorio
ALTER TABLE agenda.cita ADD CONSTRAINT cita_sin_empalme_medico
  EXCLUDE USING gist (tenant_id WITH =, medico_id WITH =, tstzrange(inicio, fin) WITH &&)
  WHERE (estado NOT IN ('cancelada','no_asistio','reprogramada','se_retiro') AND NOT sobrecupo);

ALTER TABLE agenda.cita ADD CONSTRAINT cita_sin_empalme_recurso
  EXCLUDE USING gist (tenant_id WITH =, recurso_id WITH =, tstzrange(inicio, fin) WITH &&)
  WHERE (estado NOT IN ('cancelada','no_asistio','reprogramada','se_retiro') AND NOT sobrecupo);

ALTER TABLE agenda.cita ADD CONSTRAINT cita_rango_valido CHECK (fin > inicio);
```

La **disponibilidad no se guarda**: se calcula al vuelo (horarios − ausencias − bloqueos − citas activas). Con ~100 citas/día por tenant es barato y evita inconsistencias.

### 4.8 `expediente`

| Tabla | Columnas clave | Notas |
|-------|----------------|-------|
| `encuentro` | `folio`, `sede_id`, `paciente_id`, `medico_id`, `cita_id`, `tipo` (`consulta`, `videoconsulta`, `procedimiento`), `estado` (`abierto`, `cerrado`), `inicio`, `fin`, `motivo` | Unidad de atención (equivale a `Encounter` en FHIR) |
| `plantilla` | `codigo`, `especialidad_id`, `tipo_nota`, `version int`, `titulo_es`, `titulo_en`, `esquema jsonb` (JSON Schema), `ui_esquema jsonb`, `estado` (`borrador`, `publicada`, `retirada`) | `UNIQUE (tenant_id, codigo, version)`; una versión publicada no se edita (ADR-008) |
| `nota` | `encuentro_id`, `paciente_id`, `tipo` (`historia_clinica`, `evolucion`, `interconsulta`, `referencia`, `addendum`, `procedimiento`), `plantilla_id`, `contenido jsonb`, `texto_plano` (para búsqueda y PDF), `estado` (`borrador`, `pendiente_cofirma`, `firmada`), `autor_id`, `supervisor_id`, `nota_padre_id` (addendum), `nivel_confidencialidad`, `especialidad_id`, `hash_contenido`, `firmada_en`, `cofirmada_en` | *Trigger* de inmutabilidad (abajo) |
| `nota_liberacion` | `nota_id`, `liberada bool`, `por`, `en`, `motivo` | Separada para no tocar la nota firmada; la última fila manda |
| `signos_vitales` | `encuentro_id`, `paciente_id`, `tomado_en`, `tomado_por`, `ta_sistolica`, `ta_diastolica`, `fc`, `fr`, `temperatura`, `spo2`, `peso_kg`, `talla_cm`, `imc` (generada), `glucosa`, `perimetro_cefalico`, `perimetro_abdominal`, `dolor_eva`, `notas` | Estructurado para graficar |
| `diagnostico` | `encuentro_id`, `paciente_id`, `nota_id`, `cie10_codigo`, `tipo` (`principal`, `secundario`), `estado` (`presuntivo`, `definitivo`), `cronico bool`, `activo bool` | Alimenta la lista de problemas |
| `alergia` | `paciente_id`, `sustancia`, `tipo` (`medicamento`, `alimento`, `ambiental`), `reaccion`, `severidad`, `estado`, `registrada_por` | Bandera visible en todo el sistema |
| `receta` | `folio`, `encuentro_id`, `paciente_id`, `medico_id`, `idioma`, `estado` (`borrador`, `firmada`, `cancelada`), `token_verificacion` (para el QR), `indicaciones_generales`, `firmada_en` | Inmutable tras la firma |
| `receta_item` | `receta_id`, `producto_id` (null hasta la fase de farmacia), `medicamento_texto`, `sustancia_activa`, `presentacion`, `dosis`, `via`, `frecuencia`, `duracion`, `cantidad`, `indicaciones`, `es_controlado`, `fraccion` | |
| `orden` | `folio`, `encuentro_id`, `paciente_id`, `medico_id`, `tipo` (`laboratorio`, `imagen`, `interconsulta`), `estado`, `diagnostico_justificacion`, `indicaciones` | En el MVP solo se imprime; en la fase 4 la consume el LIS |
| `orden_item` | `orden_id`, `servicio_id`, `descripcion`, `prioridad` | |
| `documento_clinico` | `paciente_id`, `encuentro_id`, `archivo_id`, `tipo` (`estudio_externo`, `consentimiento`, `nota_historica`, `foto_clinica`, `otro`), `fecha_documento`, `descripcion`, `origen` (`migracion`, `captura`) | Las notas históricas en Word/PDF entran aquí |

```sql
-- Inmutabilidad de notas firmadas: ni la aplicación puede modificarlas
CREATE FUNCTION expediente.proteger_nota_firmada() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Las notas clínicas no se borran (use borrado lógico en borradores)' USING ERRCODE = 'P0001';
  END IF;
  IF OLD.estado = 'firmada' THEN
    RAISE EXCEPTION 'La nota % está firmada y no puede modificarse (use un addendum)', OLD.id
      USING ERRCODE = 'P0001';
  END IF;
  IF OLD.estado = 'pendiente_cofirma'
     AND (NEW.contenido IS DISTINCT FROM OLD.contenido OR NEW.autor_id IS DISTINCT FROM OLD.autor_id) THEN
    RAISE EXCEPTION 'Nota en co-firma: el contenido ya fue firmado por el autor' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER nota_inmutable BEFORE UPDATE OR DELETE ON expediente.nota
  FOR EACH ROW EXECUTE FUNCTION expediente.proteger_nota_firmada();
```

(Si el titular rechaza una nota en co-firma, se crea una **nueva** nota en borrador, copiada de la anterior; la rechazada queda como evidencia.)

### 4.9 `firma`

| Tabla | Columnas clave | Notas |
|-------|----------------|-------|
| `autoridad_certificadora` | `nombre`, `tipo` (`raiz`, `intermedia`), `certificado_pem`, `llave_ref` (referencia en KMS), `vigente_desde`, `vigente_hasta` | La raíz se genera fuera de línea; la intermedia firma los certificados de usuario |
| `certificado` | `usuario_id`, `serie`, `certificado_pem`, `llave_privada_cifrada bytea`, `kdf_sal bytea`, `kdf_parametros jsonb`, `dek_envuelta bytea`, `kek_ref`, `vigente_desde`, `vigente_hasta`, `estado` (`activo`, `revocado`, `vencido`), `motivo_revocacion` | Ver ADR-005 (llave cifrada con PIN + KMS) |
| `firma` | `documento_tipo` (`nota`, `receta`, `orden`, `consentimiento`), `documento_id`, `documento_version`, `rol` (`autor`, `cofirmante`), `firmante_id`, `certificado_id`, `algoritmo`, `hash_sha256`, `firma_cms bytea`, `firmado_en`, `ip`, `sello_id` | `UNIQUE (documento_tipo, documento_id, documento_version, rol)`. Sin UPDATE/DELETE para `medic_app` |
| `sello_tiempo` | `tipo` (`rfc3161`, `nom151`), `proveedor`, `token bytea`, `hash_sellado`, `lote_id`, `prueba_merkle jsonb`, `sellado_en` | |
| `lote_sello` | `fecha`, `raiz_merkle`, `cantidad`, `estado`, `sello_id` | Solo si se elige el sellado por lote (P-03) |

### 4.10 `caja`

| Tabla | Columnas clave | Notas |
|-------|----------------|-------|
| `cuenta` | `folio`, `sede_id`, `paciente_id`, `moneda`, `tipo` (`ambulatoria`), `responsable_pago` (`paciente`, `convenio`, `aseguradora`), `estado` (`abierta`, `liquidada`, `cancelada`), `cerrada_en` | Una moneda por cuenta (ADR-006) |
| `cargo` | `cuenta_id`, `sede_id`, `paciente_id`, `origen_tipo` (`cita`, `nota`, `no_show`, `cancelacion_tardia`, `manual`), `origen_id`, `servicio_id`, `medico_id`, `emisor_id`, `descripcion`, `cantidad numeric(10,3)`, `precio_unitario`, `moneda`, `descuento_pct`, `descuento_monto`, `subtotal`, `tasa_impuesto_id`, `impuesto_monto`, `total`, `particion_medico_pct`, `monto_medico`, `monto_centro`, `estado` (`pendiente`, `pagado`, `parcial`, `cancelado`, `condonado`), `cfdi_id` | `UNIQUE (tenant_id, origen_tipo, origen_id, servicio_id) WHERE estado <> 'cancelado'` → un evento repetido no duplica cargos. `CHECK (total = subtotal - descuento_monto + impuesto_monto)` |
| `autorizacion_descuento` | `cargo_id`, `porcentaje`, `monto`, `motivo`, `solicitado_por`, `autorizado_por`, `rol_autorizador`, `limite_rol_pct` | Toda autorización queda registrada |
| `caja` | `sede_id`, `nombre`, `activa` | Recepción RS, recepción ZR… |
| `turno` | `caja_id`, `usuario_id`, `abierto_en`, `fondo_mxn`, `fondo_usd`, `cerrado_en`, `contado_mxn`, `contado_usd`, `esperado_mxn`, `esperado_usd`, `diferencia_mxn`, `diferencia_usd`, `estado` | Un turno abierto por caja: `UNIQUE (caja_id) WHERE estado = 'abierto'` |
| `movimiento_efectivo` | `turno_id`, `tipo` (`retiro`, `ingreso`), `moneda`, `monto`, `motivo`, `autorizado_por` | |
| `pago` | `folio` (ticket), `turno_id`, `paciente_id`, `cuenta_id`, `tipo` (`pago`, `anticipo`), `cita_id` (anticipos), `moneda_cuenta`, `total_en_moneda_cuenta`, `estado` (`aplicado`, `cancelado`), `requiere_factura`, `facturado_global` | El anticipo es un pago sin aplicar (saldo a favor) |
| `pago_forma` | `pago_id`, `forma` (`efectivo`, `tarjeta_debito`, `tarjeta_credito`, `transferencia`, `vale`), `moneda`, `monto`, `tipo_cambio`, `monto_en_moneda_cuenta`, `terminal` (`clip`, `banorte`), `referencia`, `autorizacion`, `msi_meses`, `comision_pct`, `sat_forma_pago` | Pagos mixtos y en varias monedas |
| `aplicacion_pago` | `pago_id`, `cargo_id`, `monto` | Aplicación parcial o total; `SUM` por cargo ≤ total (verificado en el servicio + `CHECK` diferido por *trigger*) |
| `tipo_cambio` | `fecha`, `moneda_origen` (`USD`), `moneda_destino` (`MXN`), `valor`, `fuente` (`banxico_fix`, `manual`), `capturado_por` | `UNIQUE (tenant_id, fecha, moneda_origen, moneda_destino)` |

### 4.11 `facturacion`

| Tabla | Columnas clave | Notas |
|-------|----------------|-------|
| `emisor` | `tipo` (`centro`, `medico`), `medico_id`, `rfc`, `razon_social`, `regimen_fiscal`, `cp_expedicion`, `proveedor_ref` (id en Facturama), `csd_cargado bool`, `timbra_en_sistema bool`, `activo` | Hoy el centro timbra; los médicos se registran como emisores con `timbra_en_sistema = false` hasta resolver P-01 |
| `serie` | `emisor_id`, `sede_id`, `serie`, `folio_actual`, `tipo_comprobante` | |
| `cfdi` | `emisor_id`, `serie_id`, `folio`, `tipo` (`I`, `E`, `P`), `es_global`, `periodicidad`, `receptor jsonb` (snapshot), `moneda`, `tipo_cambio`, `subtotal`, `descuento`, `impuestos_trasladados`, `total`, `forma_pago`, `metodo_pago` (`PUE`, `PPD`), `uso_cfdi`, `estado` (`borrador`, `en_proceso`, `timbrado`, `error`, `cancelacion_solicitada`, `cancelado`), `uuid_sat`, `xml_archivo_id`, `pdf_archivo_id`, `error_detalle`, `timbrado_en`, `cancelado_en`, `motivo_cancelacion`, `uuid_sustitucion`, `idempotencia_proveedor` | |
| `cfdi_concepto` | `cfdi_id`, `cargo_id`, `pago_id` (global), `clave_prod_serv`, `clave_unidad`, `descripcion`, `cantidad`, `valor_unitario`, `importe`, `descuento`, `objeto_imp`, `impuestos jsonb` | |
| `cfdi_relacion` | `cfdi_id`, `tipo_relacion`, `uuid_relacionado` | Sustituciones, notas de crédito |

Regla: **un CFDI por emisor**. Si una cuenta tiene cargos del centro y de un médico, se generan CFDIs separados.

### 4.12 `notificaciones`

| Tabla | Columnas clave | Notas |
|-------|----------------|-------|
| `plantilla_mensaje` | `codigo` (`cita_confirmacion`, `cita_recordatorio_24h`, …), `canal`, `idioma`, `nombre_proveedor` (plantilla aprobada por Meta), `contenido`, `variables text[]`, `botones jsonb`, `activa` | Una fila por código × canal × idioma |
| `mensaje` | `paciente_id`, `canal`, `plantilla_codigo`, `idioma`, `destino`, `variables jsonb`, `estado` (`en_cola`, `enviado`, `entregado`, `leido`, `fallido`, `respondido`), `proveedor_mensaje_id`, `error`, `relacionado_tipo`, `relacionado_id`, `enviado_en`, `respuesta` | Las variables **nunca** incluyen datos clínicos |
| `webhook_entrante` | `proveedor`, `firma_valida`, `payload jsonb`, `recibido_en`, `procesado_en`, `error` | Se guarda crudo y se procesa en el worker |

### 4.13 `auditoria`

| Tabla | Columnas clave | Notas |
|-------|----------------|-------|
| `evento` | `id` (UUIDv7, PK con `ocurrido_en`), `tenant_id`, `ocurrido_en` (ms, fijada por la app), `usuario_id`, `roles text[]`, `sede_id`, `ip inet`, `user_agent`, `sesion_id`, `accion` (`leer`, `crear`, `actualizar`, `firmar`, `cancelar`, `exportar`, `imprimir`, `login`, `login_fallido`, `acceso_emergencia`, …), `entidad`, `entidad_id`, `paciente_id`, `antes jsonb`, `despues jsonb`, `motivo`; sellado: `secuencia bigint`, `hash_previo`, `hash`, `sellado_en` | **Particionada por mes** (`ocurrido_en`) más una partición `DEFAULT` (un insert nunca falla). RLS forzado también en las particiones. El job `auditoria.sellar` asigna `secuencia` (consecutiva por tenant) y encadena los hashes |

```sql
CREATE TABLE auditoria.evento ( ... ) PARTITION BY RANGE (ocurrido_en);
-- auditoria.crear_particiones(meses int): idempotente, SECURITY DEFINER; el worker la llama al arrancar y a diario
REVOKE ALL ON auditoria.evento FROM medic_app;
GRANT INSERT, SELECT ON auditoria.evento TO medic_app;
GRANT UPDATE (secuencia, hash_previo, hash, sellado_en) ON auditoria.evento TO medic_app;  -- solo el sellado
-- trigger BEFORE UPDATE: rechaza cualquier update de una fila ya sellada (hash IS NOT NULL)
```

- Sin `DELETE`/`TRUNCATE` para `medic_app`. El índice `(tenant_id, secuencia)` no es único: PostgreSQL exige incluir la clave de partición en un índice único; la unicidad la protege el candado de sellado (`pg_advisory_xact_lock` por tenant) y la detecta el verificador.
- Para que el worker liste tenants sin contexto existe la política `listar_para_worker` (solo `SELECT`, requiere `app.listar_tenants = 'on'` fijado con `set_config(..., true)`).

### 4.14 `reportes`

Solo **vistas** (y, si hace falta, vistas materializadas refrescadas por un job): `v_ingresos_diarios`, `v_citas_por_estado`, `v_productividad_medico`, `v_corte_turno`, `v_tiempos_espera`, `v_descuentos_autorizados`, `v_accesos_expediente`. Todas filtran por `tenant_id` (RLS se aplica a las tablas subyacentes con `security_invoker = true`).

## 5. Índices principales

| Tabla | Índice | Para |
|-------|--------|------|
| `pacientes.paciente` | GIN trigram sobre `unaccent(lower(nombres || ' ' || apellido_paterno || ' ' || coalesce(apellido_materno,'')))` | Búsqueda tolerante a acentos y errores |
| `pacientes.paciente` | `(tenant_id, telefono_e164)`, `(tenant_id, fecha_nacimiento)` | Duplicados y búsqueda |
| `agenda.cita` | `(tenant_id, sede_id, inicio)`, `(tenant_id, medico_id, inicio)`, `(tenant_id, paciente_id, inicio desc)` | Agenda del día, agenda del médico, historial |
| `agenda.cita` | Parcial `(inicio) WHERE estado IN ('agendada','confirmada')` | Jobs de recordatorio y de no-show |
| `expediente.*` | `(tenant_id, paciente_id, creado_en desc)` | Línea de tiempo |
| `caja.cargo` | `(tenant_id, cuenta_id)`, parcial `(paciente_id) WHERE estado IN ('pendiente','parcial')` | Cargos pendientes en caja |
| `caja.pago` | `(tenant_id, turno_id)` | Corte |
| `plataforma.outbox` | Parcial `(tenant_id, disponible_en) WHERE procesado_en IS NULL AND fallido_en IS NULL` | Despacho |
| `auditoria.evento` | `(tenant_id, paciente_id, ocurrido_en)`, `(tenant_id, usuario_id, ocurrido_en)` por partición | Consultas de acceso |

## 6. Datos semilla (migraciones)

- Catálogo de **permisos** y **roles de sistema** (ver [03](03-seguridad-y-acceso.md)).
- CIE-10 (es/en), catálogos SAT vigentes, códigos postales.
- Especialidades de CMP (11) con banderas de confidencialidad.
- Plantillas clínicas base v1 (historia clínica general, nota SOAP, gineco-obstétrica, pediatría, oftalmología, psicología).
- Plantillas de mensajes es/en.
- Tenant `cmp` con sus 2 sedes (`RS` Rosarito, `ZR` Zona Río) en `America/Tijuana`: no es migración (depende del ambiente); vive en `apps/api/db/semillas/cmp.ts` y se corre con `pnpm db:seed` (idempotente, UUID de tenant fijo).
