-- Catálogo de permisos y roles de sistema (docs/arquitectura/03-seguridad-y-acceso.md §4.2-4.3).
-- Matriz inicial propuesta en la tarea 2.2; ajustarla con CMP.
-- El rol dueño está sujeto a FORCE RLS y aquí no hay app.tenant_id: se desactiva FORCE solo durante la
-- siembra de filas de sistema (tenant_id NULL) y se restablece al final de la misma migración (transaccional).
ALTER TABLE identidad.rol NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE identidad.rol_permiso NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
INSERT INTO identidad.permiso (codigo, modulo, descripcion) VALUES
  ('identidad.usuario.leer', 'identidad', 'Leer usuario'),
  ('identidad.usuario.crear', 'identidad', 'Crear usuario'),
  ('identidad.usuario.editar', 'identidad', 'Editar usuario'),
  ('identidad.usuario.bloquear', 'identidad', 'Bloquear usuario'),
  ('identidad.rol.leer', 'identidad', 'Leer rol'),
  ('identidad.rol.administrar', 'identidad', 'Administrar rol'),
  ('identidad.acceso_emergencia.solicitar', 'identidad', 'Solicitar acceso emergencia'),
  ('identidad.acceso_emergencia.revisar', 'identidad', 'Revisar acceso emergencia'),
  ('organizacion.sede.administrar', 'organizacion', 'Administrar sede'),
  ('organizacion.recurso.administrar', 'organizacion', 'Administrar recurso'),
  ('organizacion.configuracion.administrar', 'organizacion', 'Administrar configuracion'),
  ('catalogos.servicio.leer', 'catalogos', 'Leer servicio'),
  ('catalogos.servicio.administrar', 'catalogos', 'Administrar servicio'),
  ('catalogos.precio.leer', 'catalogos', 'Leer precio'),
  ('catalogos.precio.administrar', 'catalogos', 'Administrar precio'),
  ('catalogos.impuesto.administrar', 'catalogos', 'Administrar impuesto'),
  ('pacientes.paciente.leer', 'pacientes', 'Leer paciente'),
  ('pacientes.paciente.crear', 'pacientes', 'Crear paciente'),
  ('pacientes.paciente.editar', 'pacientes', 'Editar paciente'),
  ('pacientes.paciente.fusionar', 'pacientes', 'Fusionar paciente'),
  ('pacientes.confidencialidad.administrar', 'pacientes', 'Administrar confidencialidad'),
  ('pacientes.consentimiento.registrar', 'pacientes', 'Registrar consentimiento'),
  ('medicos.medico.leer', 'medicos', 'Leer medico'),
  ('medicos.medico.administrar', 'medicos', 'Administrar medico'),
  ('medicos.esquema_pago.leer', 'medicos', 'Leer esquema pago'),
  ('medicos.esquema_pago.administrar', 'medicos', 'Administrar esquema pago'),
  ('agenda.cita.leer', 'agenda', 'Leer cita'),
  ('agenda.cita.crear', 'agenda', 'Crear cita'),
  ('agenda.cita.editar', 'agenda', 'Editar cita'),
  ('agenda.cita.cancelar', 'agenda', 'Cancelar cita'),
  ('agenda.cita.checkin', 'agenda', 'Hacer check-in de cita'),
  ('agenda.cita.sobrecupo', 'agenda', 'Agendar sobrecupo en cita'),
  ('agenda.cita.leer_todas', 'agenda', 'Leer todas las citas'),
  ('agenda.horario.administrar', 'agenda', 'Administrar horario'),
  ('agenda.politica.administrar', 'agenda', 'Administrar politica'),
  ('agenda.no_show.condonar', 'agenda', 'Condonar no show'),
  ('expediente.leer', 'expediente', 'Leer expediente'),
  ('expediente.leer_todos', 'expediente', 'Leer todos los expediente'),
  ('expediente.nota.crear', 'expediente', 'Crear nota'),
  ('expediente.nota.firmar', 'expediente', 'Firmar nota'),
  ('expediente.nota.cofirmar', 'expediente', 'Cofirmar nota'),
  ('expediente.signos.registrar', 'expediente', 'Registrar signos'),
  ('expediente.receta.crear', 'expediente', 'Crear receta'),
  ('expediente.receta.firmar', 'expediente', 'Firmar receta'),
  ('expediente.orden.crear', 'expediente', 'Crear orden'),
  ('expediente.documento.subir', 'expediente', 'Subir documento'),
  ('expediente.documento.leer', 'expediente', 'Leer documento'),
  ('expediente.nota.liberar_paciente', 'expediente', 'Liberar al paciente nota'),
  ('expediente.exportar', 'expediente', 'Exportar expediente'),
  ('caja.cargo.leer', 'caja', 'Leer cargo'),
  ('caja.cargo.crear_manual', 'caja', 'Crear manualmente cargo'),
  ('caja.cargo.cancelar', 'caja', 'Cancelar cargo'),
  ('caja.pago.registrar', 'caja', 'Registrar pago'),
  ('caja.pago.cancelar', 'caja', 'Cancelar pago'),
  ('caja.descuento.aplicar', 'caja', 'Aplicar descuento'),
  ('caja.turno.abrir', 'caja', 'Abrir turno'),
  ('caja.turno.cerrar', 'caja', 'Cerrar turno'),
  ('caja.turno.ver_todos', 'caja', 'Ver todos los turnos'),
  ('caja.tipo_cambio.capturar', 'caja', 'Capturar tipo cambio'),
  ('caja.excepcion_checkin.autorizar', 'caja', 'Autorizar excepcion checkin'),
  ('facturacion.cfdi.emitir', 'facturacion', 'Emitir cfdi'),
  ('facturacion.cfdi.cancelar', 'facturacion', 'Cancelar cfdi'),
  ('facturacion.cfdi.leer', 'facturacion', 'Leer cfdi'),
  ('facturacion.global.emitir', 'facturacion', 'Emitir global'),
  ('facturacion.emisor.administrar', 'facturacion', 'Administrar emisor'),
  ('facturacion.exportar', 'facturacion', 'Exportar expediente'),
  ('notificaciones.plantilla.administrar', 'notificaciones', 'Administrar plantilla'),
  ('notificaciones.mensaje.leer', 'notificaciones', 'Leer mensaje'),
  ('reportes.operativos.leer', 'reportes', 'Leer operativos'),
  ('reportes.financieros.leer', 'reportes', 'Leer financieros'),
  ('reportes.clinicos.leer', 'reportes', 'Leer clinicos'),
  ('reportes.propios.leer', 'reportes', 'Leer propios'),
  ('auditoria.evento.leer', 'auditoria', 'Leer evento')
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO identidad.rol (id, tenant_id, codigo, nombre, descuento_max_pct) VALUES
  (uuidv7(), NULL, 'administrador', 'Administrador', 100),
  (uuidv7(), NULL, 'director_medico', 'Director médico', 100),
  (uuidv7(), NULL, 'gerente_sede', 'Gerente de sede', 20),
  (uuidv7(), NULL, 'medico', 'Médico', 0),
  (uuidv7(), NULL, 'medico_pasante', 'Médico pasante', 0),
  (uuidv7(), NULL, 'enfermeria', 'Enfermería', 0),
  (uuidv7(), NULL, 'recepcion', 'Recepción', 10),
  (uuidv7(), NULL, 'cajero', 'Cajero', 10),
  (uuidv7(), NULL, 'auditor', 'Auditor', 0)
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO identidad.rol_permiso (tenant_id, rol_id, permiso_codigo)
SELECT NULL, r.id, p.codigo FROM identidad.rol r, unnest(ARRAY[
  'identidad.usuario.leer',
  'identidad.usuario.crear',
  'identidad.usuario.editar',
  'identidad.usuario.bloquear',
  'identidad.rol.leer',
  'identidad.rol.administrar',
  'organizacion.sede.administrar',
  'organizacion.recurso.administrar',
  'organizacion.configuracion.administrar',
  'catalogos.servicio.leer',
  'catalogos.servicio.administrar',
  'catalogos.precio.leer',
  'catalogos.precio.administrar',
  'catalogos.impuesto.administrar',
  'medicos.medico.leer',
  'medicos.medico.administrar',
  'medicos.esquema_pago.leer',
  'medicos.esquema_pago.administrar',
  'agenda.horario.administrar',
  'agenda.politica.administrar',
  'notificaciones.plantilla.administrar',
  'notificaciones.mensaje.leer',
  'facturacion.emisor.administrar',
  'facturacion.exportar',
  'reportes.operativos.leer',
  'reportes.financieros.leer',
  'auditoria.evento.leer'
]) AS p(codigo)
WHERE r.tenant_id IS NULL AND r.codigo = 'administrador'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO identidad.rol_permiso (tenant_id, rol_id, permiso_codigo)
SELECT NULL, r.id, p.codigo FROM identidad.rol r, unnest(ARRAY[
  'expediente.leer',
  'expediente.leer_todos',
  'expediente.documento.leer',
  'expediente.exportar',
  'pacientes.paciente.leer',
  'pacientes.paciente.fusionar',
  'pacientes.confidencialidad.administrar',
  'identidad.acceso_emergencia.revisar',
  'notificaciones.plantilla.administrar',
  'reportes.clinicos.leer',
  'auditoria.evento.leer'
]) AS p(codigo)
WHERE r.tenant_id IS NULL AND r.codigo = 'director_medico'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO identidad.rol_permiso (tenant_id, rol_id, permiso_codigo)
SELECT NULL, r.id, p.codigo FROM identidad.rol r, unnest(ARRAY[
  'pacientes.paciente.leer',
  'agenda.cita.leer',
  'agenda.cita.crear',
  'agenda.cita.editar',
  'agenda.cita.cancelar',
  'agenda.cita.checkin',
  'agenda.cita.sobrecupo',
  'agenda.cita.leer_todas',
  'agenda.no_show.condonar',
  'caja.cargo.leer',
  'caja.cargo.crear_manual',
  'caja.cargo.cancelar',
  'caja.pago.registrar',
  'caja.pago.cancelar',
  'caja.descuento.aplicar',
  'caja.turno.abrir',
  'caja.turno.cerrar',
  'caja.turno.ver_todos',
  'caja.tipo_cambio.capturar',
  'caja.excepcion_checkin.autorizar',
  'facturacion.cfdi.emitir',
  'facturacion.cfdi.cancelar',
  'facturacion.cfdi.leer',
  'facturacion.global.emitir',
  'notificaciones.mensaje.leer',
  'reportes.operativos.leer',
  'reportes.financieros.leer'
]) AS p(codigo)
WHERE r.tenant_id IS NULL AND r.codigo = 'gerente_sede'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO identidad.rol_permiso (tenant_id, rol_id, permiso_codigo)
SELECT NULL, r.id, p.codigo FROM identidad.rol r, unnest(ARRAY[
  'pacientes.paciente.leer',
  'agenda.cita.leer',
  'agenda.cita.editar',
  'expediente.leer',
  'expediente.nota.crear',
  'expediente.nota.firmar',
  'expediente.nota.cofirmar',
  'expediente.signos.registrar',
  'expediente.receta.crear',
  'expediente.receta.firmar',
  'expediente.orden.crear',
  'expediente.documento.subir',
  'expediente.documento.leer',
  'expediente.nota.liberar_paciente',
  'identidad.acceso_emergencia.solicitar',
  'reportes.propios.leer'
]) AS p(codigo)
WHERE r.tenant_id IS NULL AND r.codigo = 'medico'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO identidad.rol_permiso (tenant_id, rol_id, permiso_codigo)
SELECT NULL, r.id, p.codigo FROM identidad.rol r, unnest(ARRAY[
  'pacientes.paciente.leer',
  'agenda.cita.leer',
  'agenda.cita.editar',
  'expediente.leer',
  'expediente.nota.crear',
  'expediente.signos.registrar',
  'expediente.receta.crear',
  'expediente.orden.crear',
  'expediente.documento.subir',
  'expediente.documento.leer',
  'expediente.nota.liberar_paciente',
  'identidad.acceso_emergencia.solicitar',
  'reportes.propios.leer'
]) AS p(codigo)
WHERE r.tenant_id IS NULL AND r.codigo = 'medico_pasante'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO identidad.rol_permiso (tenant_id, rol_id, permiso_codigo)
SELECT NULL, r.id, p.codigo FROM identidad.rol r, unnest(ARRAY[
  'pacientes.paciente.leer',
  'agenda.cita.leer',
  'agenda.cita.leer_todas',
  'expediente.leer',
  'expediente.signos.registrar'
]) AS p(codigo)
WHERE r.tenant_id IS NULL AND r.codigo = 'enfermeria'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO identidad.rol_permiso (tenant_id, rol_id, permiso_codigo)
SELECT NULL, r.id, p.codigo FROM identidad.rol r, unnest(ARRAY[
  'pacientes.paciente.leer',
  'pacientes.paciente.crear',
  'pacientes.paciente.editar',
  'pacientes.consentimiento.registrar',
  'agenda.cita.leer',
  'agenda.cita.crear',
  'agenda.cita.editar',
  'agenda.cita.cancelar',
  'agenda.cita.checkin',
  'agenda.cita.leer_todas',
  'caja.cargo.leer',
  'caja.pago.registrar',
  'caja.descuento.aplicar',
  'caja.turno.abrir',
  'caja.turno.cerrar',
  'notificaciones.mensaje.leer'
]) AS p(codigo)
WHERE r.tenant_id IS NULL AND r.codigo = 'recepcion'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO identidad.rol_permiso (tenant_id, rol_id, permiso_codigo)
SELECT NULL, r.id, p.codigo FROM identidad.rol r, unnest(ARRAY[
  'pacientes.paciente.leer',
  'caja.cargo.leer',
  'caja.cargo.crear_manual',
  'caja.pago.registrar',
  'caja.descuento.aplicar',
  'caja.turno.abrir',
  'caja.turno.cerrar',
  'facturacion.cfdi.emitir',
  'facturacion.cfdi.leer'
]) AS p(codigo)
WHERE r.tenant_id IS NULL AND r.codigo = 'cajero'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO identidad.rol_permiso (tenant_id, rol_id, permiso_codigo)
SELECT NULL, r.id, p.codigo FROM identidad.rol r, unnest(ARRAY[
  'auditoria.evento.leer',
  'reportes.operativos.leer',
  'reportes.financieros.leer'
]) AS p(codigo)
WHERE r.tenant_id IS NULL AND r.codigo = 'auditor'
ON CONFLICT DO NOTHING;--> statement-breakpoint
ALTER TABLE identidad.rol FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE identidad.rol_permiso FORCE ROW LEVEL SECURITY;
