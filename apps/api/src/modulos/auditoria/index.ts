// API pública del módulo: otros módulos solo importan de aquí.
export { AuditoriaModule, AuditoriaWorkerModule } from './auditoria.module.js';
export { AuditoriaService, type DatosEvento } from './aplicacion/auditoria.service.js';
export { SelladoService } from './aplicacion/sellado.service.js';
export { AuditarLectura } from './http/auditar-lectura.js';
