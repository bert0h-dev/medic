# Respuestas del Centro Médico del Pacífico (CMP)
**Director Médico – Rosarito / Tijuana, Baja California**

---

## Generales

1. **¿Qué tipo de centro es exactamente?**  
   Centro de consulta externa de especialidades médicas con auxiliares diagnósticos propios (laboratorio clínico + imagenología básica) y farmacia. **No** tenemos hospitalización ni quirófanos. Somos una red de 2 clínicas actualmente (modelo “centro médico ambulatorio de especialidades”).

2. **¿Cuántas sedes hoy y cuántas en 2–3 años?**  
   Hoy **2 sedes** (Rosarito y zona Río de Tijuana). En 2–3 años planeamos llegar a **4–5 sedes** en la zona fronteriza (incluyendo posible apertura en Ensenada o Playas de Tijuana).

3. **¿Cuántos consultorios, médicos, consultas/día, estudios de laboratorio/día?**  
   - 18 consultorios activos (12 en sede principal + 6 en la segunda).  
   - 22 médicos activos (algunos part-time).  
   - ≈ 85–110 consultas/día entre ambas sedes.  
   - Laboratorio: ≈ 70–90 estudios/día.  
   - Imagen: ≈ 25–35 estudios/día (principalmente USG y rayos X).

4. **¿Qué sistemas usan hoy? ¿Qué funciona y qué no? ¿Qué datos hay que migrar?**  
   - Agenda y expediente: sistema local muy limitado (casi solo agenda + notas en Word/PDF).  
   - Laboratorio: software del analizador + hojas de cálculo.  
   - Farmacia: sistema de punto de venta básico.  
   - Facturación: SAT + sistema contable externo.  

   **Qué no funciona**: no hay expediente clínico electrónico real, no hay integración entre módulos, no hay portal del paciente, no hay control de inventario/farmacia conectado, reportes manuales, riesgo alto de pérdida de información y duplicidad.  

   **Datos a migrar**: pacientes (datos demográficos + historial de consultas), citas históricas, resultados de laboratorio de los últimos 3 años, inventario de farmacia y catálogo de servicios/precios.

5. **¿El sistema es solo para este centro o se piensa vender a otros (SaaS / multi-tenant)?**  
   Primero para uso interno del centro. Si el sistema funciona bien, **sí** contemplamos convertirlo en SaaS multi-tenant para vender a otras clínicas de especialidades en la región (modelo de negocio secundario).

6. **¿Presupuesto y fecha objetivo para el MVP?**  
   Presupuesto inicial para MVP ≈ $350,000–450,000 MXN (desarrollo + infraestructura primer año). Objetivo de MVP funcional: **4–5 meses**.

7. **¿Preferencia de nube o servidor local? ¿Política sobre dónde residen los datos?**  
   Preferencia por **nube** (AWS o Azure con región México/US West) con posibilidad de híbrido. Los datos clínicos y personales **deben residir en territorio mexicano o en un proveedor que cumpla con la LFPDPPP y lineamientos de la Secretaría de Salud**. No aceptamos datos clínicos fuera de control claro.

---

## Médicos y consulta

8. **¿Qué especialidades hay? ¿Alguna requiere formularios especiales?**  
   Medicina General, Medicina Interna, Pediatría, Ginecología-Obstetricia, Traumatología y Ortopedia, Dermatología, Oftalmología, Odontología general + especialidades dentales, Cardiología, Nutrición y Psicología.  

   **Formularios especiales necesarios**: Odontología (odontograma), Ginecología (historia gineco-obstétrica + colposcopia), Pediatría (crecimiento y desarrollo + cartilla de vacunación), Oftalmología (refracción y fondo de ojo).

9. **¿Médicos empleados, externos o mixtos? ¿Cómo se les paga?**  
   Modelo **mixto**. Algunos médicos son empleados (nómina), la mayoría son externos por honorarios o porcentaje de consulta.  
   Formas de pago: porcentaje de la consulta (60/40 o 70/30 según especialidad), renta de consultorio fija + porcentaje, o puro honorario por acto.

10. **¿Los médicos externos facturan a su nombre o factura el centro?**  
    Los médicos externos **facturan a su nombre** la mayoría de las veces. El centro factura los estudios, farmacia y algunos paquetes. Hay casos mixtos.

11. **¿Hay residentes o pasantes que requieran supervisión de notas?**  
    Sí tenemos pasantes de medicina y odontología. Requieren **supervisión y co-firma** de notas por el médico titular.

12. **¿Se quiere telemedicina?**  
    Sí, la queremos. Inicialmente para seguimiento y primera consulta de algunas especialidades (Medicina Interna, Dermatología, Psicología, Nutrición).

13. **¿Qué tipo de firma electrónica es aceptable para su área jurídica?**  
    Aceptamos firma electrónica avanzada (e.firma / FIEL) o firma electrónica simple con certificado digital que cumpla con la NOM y la normativa de la Secretaría de Salud / COFEPRIS. Preferimos una solución que genere evidencia fuerte (hash + timestamp + certificado).

---

## Agenda

14. **¿Se cobra antes o después de la consulta?**  
    Preferimos cobro **antes** de la consulta (o al menos un anticipo). Se permite pago posterior solo en casos de convenios empresariales o aseguradoras.

15. **¿Política de no-show y cancelaciones?**  
    Política de cobro de no-show (50–100% según especialidad) si no cancelan con 12–24 h de anticipación. El sistema debe registrar y aplicar automáticamente.

16. **¿Los pacientes deben poder agendar solos por internet? ¿Todos los médicos lo aceptan?**  
    Sí, los pacientes **deben poder agendar solos** por internet y WhatsApp. No todos los médicos aceptan agenda abierta (algunos solo por referidos o lista de espera). El sistema debe permitir controlar esto por médico/horario.

17. **¿Ya tienen cuenta de WhatsApp Business? ¿Número dedicado?**  
    Sí tenemos cuenta de WhatsApp Business con número dedicado. Es el canal principal de comunicación con pacientes.

---

## Farmacia

18. **¿La farmacia vende al público, solo surte internamente, o ambos?**  
    Vende al público **y** surte internamente las recetas del centro (ambos).

19. **¿Es la misma razón social que la clínica?**  
    Misma razón social que la clínica (por ahora). Evaluamos separar en el futuro.

20. **¿Manejan medicamentos controlados (fracción I, II, III)? ¿Libro físico o electrónico?**  
    Sí manejamos fracción II y III. Actualmente libro físico; queremos migrar a **libro electrónico** validado.

21. **¿Número aproximado de productos (SKU) y proveedores?**  
    ≈ 1,800–2,200 SKU activos. 8–10 proveedores principales + distribuidores regionales.

---

## Laboratorio e imagen

22. **¿Laboratorio propio? ¿Qué áreas?**  
    Sí. Áreas: Hematología, Química clínica, Inmunología básica, Orina y copro, Microbiología limitada.

23. **¿Qué equipos automatizados tienen? ¿Tienen middleware?**  
    Analizadores de química (Mindray / Roche) y hematología automatizados. Tenemos middleware básico del fabricante, pero no está integrado con el expediente.

24. **¿Envían estudios a laboratorios de referencia? ¿A cuáles?**  
    Sí enviamos a 2 laboratorios de referencia (uno local y uno nacional) para estudios especializados.

25. **¿Tienen rayos X / ultrasonido / tomografía? ¿Ya tienen PACS?**  
    Rayos X digital y Ultrasonido. **No** tenemos tomografía. Contamos con PACS básico (del fabricante del equipo de rayos X). Queremos un PACS más robusto e integrado.

---

## Finanzas

26. **¿Convenios con empresas? ¿Cuántos?**  
    Sí, aproximadamente 12–15 empresas/convenios activos.

27. **¿Trabajan con aseguradoras (pago directo o reembolso)?**  
    Trabajamos principalmente con **reembolso**. Pago directo solo con 2–3 aseguradoras y algunos seguros de gastos médicos menores.

28. **¿Qué PAC y qué sistema contable usan?**  
    Usamos un PAC autorizado (Facturama / similar) y sistema contable externo (Contpaqi / Aspel). Queremos integración nativa o por API.

29. **¿Qué formas de pago aceptan? ¿Terminal bancaria de qué proveedor?**  
    Efectivo, transferencia, tarjetas de crédito/débito y algunos meses sin intereses. Terminal bancaria de **Clip** y **Banorte**.

30. **¿Quién autoriza descuentos y hasta qué monto?**  
    Autorizados por recepción hasta 10 %, por gerencia de sede hasta 20 %, y por dirección médica o administración general por encima de eso. El sistema debe registrar quién autorizó y el motivo.

---

## Privacidad y cumplimiento

31. **¿Tienen aviso de privacidad vigente y responsable de datos personales?**  
    Sí tenemos aviso de privacidad vigente y responsable de datos personales designado (cumple LFPDPPP).

32. **¿Hay expedientes con confidencialidad especial?**  
    Sí. Salud mental, VIH, y expedientes del personal del propio centro requieren niveles de acceso más restrictivos.

33. **¿Qué podrá ver el paciente en el portal?**  
    El paciente podrá ver **resultados de laboratorio e imagen**, citas, recetas y facturas. Las **notas médicas completas** solo se liberarán si el médico lo autoriza expresamente (no de forma automática).

34. **¿Quién es el responsable sanitario de cada área?**  
    - **Clínica / consulta**: Director Médico (servidor de la nación).  
    - **Farmacia**: Químico Farmacéutico Biólogo responsable.  
    - **Laboratorio**: Químico responsable sanitario registrado ante COFEPRIS.

---

*Documento generado a partir de las respuestas oficiales del Centro Médico del Pacífico.*