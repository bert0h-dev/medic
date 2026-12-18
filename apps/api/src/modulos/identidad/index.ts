// API pública del módulo: otros módulos solo importan de aquí.
export { IdentidadModule } from './identidad.module.js';
export { PermisosService } from './aplicacion/permisos.service.js'; // invalidarPermisos(usuarioId) al cambiar roles
export { RequierePermiso } from './http/requiere-permiso.js';
export { SesionPendientePermitida } from './http/sesion-pendiente-permitida.js';
export { Publica } from '../../plataforma/http/publica.js';
