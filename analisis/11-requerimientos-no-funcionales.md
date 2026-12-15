# 11 · Requerimientos no funcionales

| ID | Categoría | Requerimiento | Meta sugerida |
|----|-----------|---------------|---------------|
| RNF-01 | Disponibilidad | El sistema debe estar disponible durante el horario de operación; si hay urgencias, 24/7 | ≥ 99.5 % mensual (≈ 3.6 h de caída/mes máx.) |
| RNF-02 | Rendimiento | Tiempo de respuesta de pantallas operativas (búsqueda de paciente, abrir expediente, agendar) | p95 < 1 s |
| RNF-03 | Rendimiento | Generación de reportes complejos | < 10 s o en segundo plano con aviso |
| RNF-04 | Escalabilidad | Soportar crecimiento a varias sedes sin rediseño | Multisede en el modelo de datos desde el día 1 |
| RNF-05 | Concurrencia | Usuarios simultáneos | ~60 usuarios internos simultáneos + portal (volumen CMP: ~100 consultas/día en 2 sedes) |
| RNF-06 | Respaldos | Respaldos automáticos cifrados, en ubicación geográfica distinta | Diario completo + continuo (PITR); RPO ≤ 15 min, RTO ≤ 4 h |
| RNF-07 | Retención | Conservación de expedientes 📜 | ≥ 5 años desde el último acto médico (recomendado: indefinido con archivo histórico) |
| RNF-08 | Integridad | Los documentos clínicos firmados son inmutables; cambios por versión | Obligatorio |
| RNF-09 | Auditoría | Bitácora de lectura y escritura de datos clínicos, inalterable | Obligatorio, retención ≥ 5 años |
| RNF-10 | Seguridad | Cifrado en tránsito (TLS 1.2+) y en reposo (disco y respaldos; campos muy sensibles cifrados a nivel aplicación) | Obligatorio |
| RNF-11 | Usabilidad | Interfaz en español, clara, optimizada para teclado en recepción y para tableta en consultorio | Pruebas con usuarios reales |
| RNF-12 | Usabilidad | Tiempo de capacitación por rol | Recepción/caja < 2 h; médico < 1 h |
| RNF-13 | Accesibilidad | Portal del paciente accesible | WCAG 2.1 AA |
| RNF-14 | Compatibilidad | Navegadores modernos (Chrome, Edge, Firefox, Safari); diseño responsivo | Últimas 2 versiones |
| RNF-15 | Impresión | Recetas, etiquetas, tickets y reportes con formatos exactos | Impresoras láser, térmicas de tickets (80 mm) y de etiquetas |
| RNF-16 | Hardware periférico | Lector de código de barras, impresora de etiquetas, firma en tableta, TPV | Compatibilidad verificada |
| RNF-17 | Continuidad | Plan ante caída de internet: modo de contingencia (agenda del día e impresión previa) o modo offline limitado | ⚠️ Definir con el cliente |
| RNF-18 | Mantenibilidad | Código modular, pruebas automatizadas, CI/CD, documentación | Cobertura de pruebas en reglas críticas (cobros, inventario, firmas) |
| RNF-19 | Observabilidad | Logs centralizados, métricas, alertas de errores (Sentry o similar) | Obligatorio en producción |
| RNF-20 | Interoperabilidad | API documentada; preparado para HL7 FHIR | API REST con OpenAPI |
| RNF-21 | Internacionalización | Textos externalizados; fechas, moneda y zona horaria configurables | **es/en activo** del lado del paciente (mensajes, documentos, portal); personal en español |
| RNF-22 | Zona horaria | Almacenar en UTC, mostrar en la zona IANA de la sede (`America/Tijuana` sí cambia de horario en verano) | Obligatorio |
| RNF-23 | Configurabilidad | Catálogos, precios, plantillas, mensajes, formatos de impresión editables sin programar | Obligatorio |
| RNF-24 | Migración | Importar pacientes, citas históricas, notas antiguas (Word/PDF como adjuntos), 3 años de resultados de laboratorio, catálogos e inventario | Herramienta de importación con validación |
| RNF-25 | Residencia de datos | Datos clínicos y personales alojados **solo en regiones de nube en México** | Obligatorio (requisito del cliente) |
| RNF-26 | Portabilidad | El núcleo no depende de servicios propietarios de una nube | Contenedores + PostgreSQL + API S3 |
