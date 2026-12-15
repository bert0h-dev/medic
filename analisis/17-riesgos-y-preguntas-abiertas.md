# 17 · Riesgos y preguntas abiertas

## 1. Riesgos

| ID | Riesgo | Prob. | Impacto | Mitigación |
|----|--------|:-----:|:-------:|------------|
| R-01 | **Resistencia al cambio** de médicos (prefieren papel o su propio sistema) | Alta | Alto | Involucrar a 2–3 médicos "campeones" desde el diseño; enfocarse en rapidez de captura; capacitación corta; plantillas personalizadas |
| R-02 | **Alcance que crece sin control** ("ya que estamos, agreguen…") | Alta | Alto | MVP firmado; backlog priorizado; control de cambios formal |
| R-03 | **Incumplimiento normativo** (NOM-004, datos personales, controlados) | Media | Muy alto | Revisión con jurídico y responsable sanitario antes de producción; checklist de cumplimiento por módulo |
| R-04 | **Fuga o acceso indebido a datos clínicos** | Media | Muy alto | 2FA, mínimo privilegio, bitácora, cifrado, pentest, capacitación al personal |
| R-05 | **Pérdida de datos** | Baja | Muy alto | Respaldos automáticos probados, PITR, réplica en otra región |
| R-06 | **Caída de internet** en el centro | Media | Alto | Doble proveedor, plan de contingencia en papel, evaluación de modo offline |
| R-07 | **Migración de datos sucios** del sistema/Excel anterior | Alta | Medio | Herramienta de importación con validación y reporte de errores; limpieza previa; migrar solo lo necesario |
| R-08 | **Integraciones de terceros** (PAC, WhatsApp, equipos de lab) con demoras o cambios | Media | Medio | Capa de adaptadores; proveedor alterno identificado; iniciar trámites de WhatsApp Business temprano (verificación de negocio tarda) |
| R-09 | **Rendimiento** degradado con la bitácora y archivos creciendo | Media | Medio | Particionado, índices, réplica de lectura para reportes, almacenamiento de objetos |
| R-10 | **Dependencia de una sola persona** que conoce el sistema | Media | Alto | Documentación, ADRs, revisiones de código, pruebas automatizadas |
| R-11 | Subestimar la **complejidad del laboratorio** (valores de referencia, interfaces, microbiología) | Alta | Medio | Fase dedicada; involucrar al QFB responsable; evaluar integrar un LIS existente |
| R-12 | **Errores de facturación** (CFDI rechazados, IVA incorrecto) | Media | Alto | Validar con contador; ambiente de pruebas del PAC; pruebas automatizadas de cálculo |

| R-13 | **Presupuesto y un solo desarrollador** (v0.2): el MVP de 4–5 meses no deja margen; enfermedad o rotación detienen el proyecto | Alta | Muy alto | MVP recortado ([15](15-alcance-fases-y-roadmap.md)); colchón de 2 semanas; documentación y ADRs; pruebas automatizadas; fases 2+ con presupuesto aparte |
| R-14 | **Migración del número de WhatsApp** a la Cloud API (v0.2): interrumpe el uso actual del equipo | Media | Medio | Planear la migración, bandeja compartida o número nuevo para notificaciones automáticas |
| R-15 | **Aceptación jurídica/COFEPRIS** de la firma con CA interna y del libro electrónico de controlados (v0.2) | Media | Alto | Validar antes de construir; alternativa e.firma |

## 2. Preguntas abiertas para el cliente

> ✅ **Respondidas el 2026-12-14** por el Director Médico de CMP: ver [docs/01](../docs/01-informacion-recolectada.md). El análisis de las respuestas y las **preguntas que siguen pendientes (P-01 a P-10)** están en [18 · Validación y ajustes v0.2](18-validacion-y-ajustes-v0.2.md).

### Generales
1. ¿Qué tipo de centro es exactamente? (consulta externa / con auxiliares / con hospitalización / red de clínicas)
2. ¿Cuántas sedes hoy y cuántas en 2–3 años?
3. ¿Cuántos consultorios, médicos, consultas/día, estudios de laboratorio/día?
4. ¿Qué sistemas usan hoy? ¿Qué funciona y qué no? ¿Qué datos hay que migrar?
5. ¿El sistema es solo para este centro o se piensa vender a otros (SaaS / multi-tenant)?
6. ¿Presupuesto y fecha objetivo para el MVP?
7. ¿Preferencia de nube o servidor local? ¿Política sobre dónde residen los datos?

### Médicos y consulta
8. ¿Qué especialidades hay? ¿Alguna requiere formularios especiales (odontología, ginecología, pediatría, oftalmología)?
9. ¿Médicos empleados, externos o mixtos? ¿Cómo se les paga (porcentaje, renta, honorarios)?
10. ¿Los médicos externos facturan a su nombre o factura el centro?
11. ¿Hay residentes o pasantes que requieran supervisión de notas?
12. ¿Se quiere telemedicina?
13. ¿Qué tipo de firma electrónica es aceptable para su área jurídica?

### Agenda
14. ¿Se cobra antes o después de la consulta?
15. ¿Política de no-show y cancelaciones?
16. ¿Los pacientes deben poder agendar solos por internet? ¿Todos los médicos lo aceptan?
17. ¿Ya tienen cuenta de WhatsApp Business? ¿Número dedicado?

### Farmacia
18. ¿La farmacia vende al público, solo surte internamente, o ambos?
19. ¿Es la misma razón social que la clínica?
20. ¿Manejan medicamentos controlados (fracción I, II, III)? ¿Libro físico o electrónico?
21. ¿Número aproximado de productos (SKU) y proveedores?

### Laboratorio e imagen
22. ¿Laboratorio propio? ¿Qué áreas (hematología, química, microbiología…)?
23. ¿Qué equipos automatizados tienen (marca/modelo)? ¿Tienen middleware?
24. ¿Envían estudios a laboratorios de referencia? ¿A cuáles?
25. ¿Tienen rayos X / ultrasonido / tomografía? ¿Ya tienen PACS?

### Finanzas
26. ¿Convenios con empresas? ¿Cuántos?
27. ¿Trabajan con aseguradoras (pago directo o reembolso)?
28. ¿Qué PAC y qué sistema contable usan?
29. ¿Qué formas de pago aceptan? ¿Terminal bancaria de qué proveedor?
30. ¿Quién autoriza descuentos y hasta qué monto?

### Privacidad y cumplimiento
31. ¿Tienen aviso de privacidad vigente y responsable de datos personales?
32. ¿Hay expedientes con confidencialidad especial (salud mental, VIH, personal del centro)?
33. ¿Qué podrá ver el paciente en el portal: solo resultados, o también notas médicas?
34. ¿Quién es el responsable sanitario de cada área (clínica, farmacia, laboratorio)?

## 3. Próximos pasos

1. Sesión de validación de este análisis con dirección (2–3 h).
2. Entrevistas cortas por rol (recepción, médico, enfermería, farmacia, laboratorio, caja) y **observación en sitio** de un día de operación.
3. Recolección de formatos actuales (recetas, notas, reportes de laboratorio, tickets, facturas).
4. Ajustar requerimientos y prioridades → **documento de alcance firmado**.
5. Wireframes del MVP → validación con usuarios.
6. Diseño técnico detallado (modelo de datos definitivo, ADRs) → inicio de desarrollo.
