# 02 · Actores, roles y permisos

## 1. Actores del sistema

### Internos (personal del centro)

| Rol | Descripción | Necesidades principales |
|-----|-------------|-------------------------|
| **Super administrador** | Equipo técnico / proveedor | Configuración global, multisede, soporte |
| **Director / Administrador general** | Dueño o gerente | Reportes, configuración de catálogos, precios, usuarios |
| **Director médico** | Responsable sanitario | Supervisión clínica, auditoría de expedientes, protocolos |
| **Gerente de sede** *(v0.2)* | Responsable operativo de una sede | Supervisión de recepción y caja, autoriza descuentos hasta 20 %, reportes de su sede |
| **Médico** | General o especialista, interno o externo | Agenda propia, expediente, notas, recetas, órdenes |
| **Médico residente / pasante** | Médico en formación | Captura notas que requieren **firma/visto bueno** de un médico titular |
| **Enfermería** | Enfermeras(os) | Triage, signos vitales, notas de enfermería, aplicación de medicamentos |
| **Recepción** | Recepcionistas, call center | Agenda, registro de pacientes, check-in |
| **Cajero** | Cobro | Cobros, cortes de caja, facturas |
| **Farmacéutico / Responsable sanitario de farmacia** | Químico responsable | Dispensación, controlados, inventario |
| **Auxiliar de farmacia** | Despachador | Venta de mostrador, surtido de recetas |
| **Químico / Responsable de laboratorio** | QFB responsable | Validación y liberación de resultados |
| **Técnico de laboratorio / Flebotomista** | Toma y proceso de muestras | Toma de muestras, captura de resultados |
| **Técnico radiólogo** | Imagenología | Realización de estudios |
| **Médico radiólogo** | Imagenología | Interpretación y firma de reportes |
| **Almacén / Compras** | Abastecimiento | Órdenes de compra, recepción de mercancía, proveedores |
| **Contabilidad / Facturación** | Administración | Facturación, cuentas por cobrar, aseguradoras |
| **Trabajo social** (si aplica tipo C) | Apoyo al paciente | Estudios socioeconómicos, descuentos |
| **Auditor** | Interno o externo | Solo lectura sobre bitácoras y reportes |

### Externos

| Actor | Interacción |
|-------|-------------|
| **Paciente** | Portal / app: agenda, resultados, recetas, pagos, facturas |
| **Familiar / Tutor / Responsable** | Acceso delegado a menores o dependientes |
| **Médico externo referente** | Envía pacientes, consulta resultados de sus referidos |
| **Empresa con convenio** | Consulta de servicios de sus empleados, estados de cuenta |
| **Aseguradora** | Autorizaciones, envío de documentación para reembolso / pago directo |
| **Laboratorio de referencia (maquila)** | Recibe muestras que el centro no procesa y devuelve resultados |
| **Proveedores** | Reciben órdenes de compra |
| **SAT / PAC** | Timbrado de CFDI |
| **Servicios de mensajería** | WhatsApp, SMS, correo |

## 2. Modelo de permisos propuesto

**RBAC (control de acceso basado en roles) + reglas de contexto (ABAC ligero):**

- Un **usuario** puede tener **uno o varios roles** (ej. un médico que también es director médico).
- Cada rol tiene **permisos** granulares del tipo `modulo.recurso.accion` (ej. `expediente.nota.firmar`).
- Reglas de contexto adicionales:
  - **Por sede**: el usuario solo ve datos de las sedes asignadas.
  - **Por relación de atención**: un médico solo ve expedientes de pacientes que ha atendido o tiene agendados, salvo permiso explícito. 📜 (principio de mínimo privilegio, NOM-024)
  - **Acceso de emergencia ("romper el cristal")**: acceso temporal a un expediente no asignado, con justificación obligatoria y alerta al director médico.
  - **Pacientes VIP / confidenciales**: expedientes marcados con acceso restringido (personal del centro, figuras públicas, VIH, salud mental).

## 3. Matriz de permisos (resumen)

Leyenda: **C** crear · **L** leer · **E** editar · **X** eliminar/cancelar · **F** firmar/validar · **—** sin acceso

| Recurso | Admin | Dir. médico | Médico | Enfermería | Recepción | Caja | Farmacia | Laboratorio | Paciente |
|---------|:-----:|:-----------:|:------:|:----------:|:---------:|:----:|:--------:|:-----------:|:--------:|
| Datos demográficos del paciente | CLE | L | LE | L | CLE | L | L | L | L(E propio) |
| Expediente clínico (notas) | — | L | CLEF¹ | L | — | — | — | — | L² |
| Signos vitales / triage | — | L | CL | CLE | — | — | — | — | L |
| Agenda / citas | L | L | CLEX (propia) | L | CLEX | L | — | L | CX (propias) |
| Recetas | — | L | CLF | L | — | L | L | — | L |
| Dispensación | — | L | — | L³ | — | L | CLE | — | — |
| Medicamentos controlados | — | L | CF | — | — | — | CLEF⁴ | — | — |
| Órdenes de laboratorio | — | L | CLX | CL | CL⁵ | L | — | L | L |
| Resultados de laboratorio | — | L | L | L | L⁶ | — | — | CLEF | L⁷ |
| Cobros / caja | L | — | — | — | L | CLEX | C⁸ | C⁸ | L (propios) |
| Facturación CFDI | L | — | — | — | — | CL | — | — | CL (propias) |
| Inventario | L | — | — | L | — | — | CLE | CLE (reactivos) | — |
| Catálogos y precios | CLEX | L | — | — | L | L | L | L | — |
| Usuarios y roles | CLEX | — | — | — | — | — | — | — | — |
| Reportes | L | L | L (propios) | — | — | L (cortes) | L | L | — |
| Bitácora de auditoría | L | L | — | — | — | — | — | — | — |

Notas:
1. Una nota firmada **no se edita ni se borra**: solo se agrega una nota aclaratoria / addendum (📜 NOM-004).
2. El paciente tiene derecho a un resumen clínico; el acceso completo al expediente vía portal es decisión del centro (⚠️ validar).
3. Enfermería registra la **aplicación** de medicamentos en hospitalización/urgencias.
4. Solo el responsable sanitario lleva el libro de control de estupefacientes y psicotrópicos.
5. Recepción puede crear órdenes de "estudios sin consulta" (paciente que llega directo a laboratorio).
6. Recepción puede **entregar** resultados ya liberados, no verlos en detalle (⚠️ validar).
7. Solo resultados **validados y liberados**; opcionalmente con retención hasta que el médico los revise (valores críticos, VIH, oncológicos).
8. Farmacia y laboratorio pueden tener su propio punto de cobro.

## 4. Requerimientos de gestión de usuarios

| ID | Requerimiento | Prioridad |
|----|---------------|:---------:|
| RF-USR-01 | Alta, baja (lógica) y edición de usuarios con roles múltiples | M |
| RF-USR-02 | Roles configurables por el administrador (crear roles personalizados) | S |
| RF-USR-03 | Asignación de usuarios a una o varias sedes | M |
| RF-USR-04 | Autenticación con contraseña robusta + 2FA obligatorio para roles clínicos y administrativos | M |
| RF-USR-05 | Bloqueo tras N intentos fallidos; recuperación de contraseña segura | M |
| RF-USR-06 | Cierre de sesión automático por inactividad (configurable, ej. 15 min en consultorio) | M |
| RF-USR-07 | Firma electrónica del médico para notas y recetas: certificado por usuario + PIN + sello de tiempo; e.firma (FIEL) opcional (ver [12](12-normatividad-seguridad-y-privacidad.md) §4) | M |
| RF-USR-08 | Registro de cédula profesional y de especialidad del médico (validable contra el Registro Nacional de Profesionistas) | M |
| RF-USR-09 | Acceso de emergencia con justificación y alerta | S |
| RF-USR-12 | **Niveles de confidencialidad** del expediente: normal / restringido (salud mental, VIH) / personal del centro; Psicología restringida por defecto *(confirmado por el cliente)* | M |
| RF-USR-13 | **Umbrales de descuento por rol**: recepción ≤ 10 %, gerente de sede ≤ 20 %, dirección médica / administración general sin límite (configurables) | M |
| RF-USR-10 | Inicio de sesión rápido en estaciones compartidas (PIN / tarjeta / cambio de usuario sin cerrar todo) | C |
| RF-USR-11 | SSO con Google / Microsoft para personal | C |
