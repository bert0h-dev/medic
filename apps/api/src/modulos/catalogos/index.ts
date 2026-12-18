// API pública del módulo: otros módulos solo importan de aquí.
export { CatalogosModule } from './catalogos.module.js';
export { CatalogosService } from './aplicacion/catalogos.service.js';
export { calcularImpuesto, type TasaAplicable } from './dominio/precios.js';
export { especialidad, listaPrecio, precio, servicio, tasaImpuesto } from './infra/tablas.js';
