// API pública del módulo: otros módulos solo importan de aquí.
export { sede, tenant } from './infra/tablas.js';
export { actualizarAuditado, bloquear, primera, traducirErrorPg } from './infra/escritura.js';
