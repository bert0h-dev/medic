# 16 · Mejoras e ideas (valor agregado)

Ideas que van más allá de lo básico y pueden diferenciar el sistema. Clasificadas por **impacto** y **esfuerzo** para priorizarlas después del MVP.

## 1. Experiencia del paciente

| Idea | Descripción | Impacto | Esfuerzo |
|------|-------------|:-------:|:--------:|
| **Asistente de WhatsApp** | Agendar, confirmar, reprogramar, consultar resultados listos, pedir factura, todo por WhatsApp | Alto | Medio |
| **Pre-registro y cuestionario previo** | El paciente llena sus datos y motivo de consulta desde su celular antes de llegar | Alto | Bajo |
| **Check-in con QR** | Llega, escanea un QR en recepción y queda en la fila | Medio | Bajo |
| **Tiempo de espera en vivo** | "El doctor va con 15 min de retraso" por WhatsApp | Medio | Medio |
| **Expediente personal en el portal** | Resultados con gráficas históricas, recetas, vacunas, citas | Alto | Medio |
| **Recordatorio de tratamiento y resurtido** | Avisos para tomar medicamento o resurtir crónicos | Medio | Bajo |
| **Cuentas familiares** | Una mamá gestiona citas y resultados de sus hijos y padres | Medio | Medio |
| **Encuesta NPS post-consulta** | Medición de satisfacción por médico y área | Medio | Bajo |
| **Pagos en línea y autofacturación** | Paga desde casa, factura sin hacer fila | Alto | Medio |

## 2. Productividad clínica

| Idea | Descripción | Impacto | Esfuerzo |
|------|-------------|:-------:|:--------:|
| **Nota clínica asistida por IA** | El médico dicta o se graba la consulta (con consentimiento) y la IA propone la nota SOAP; el médico revisa y firma | Muy alto | Medio |
| **Resumen inteligente del historial** | "Resume los últimos 2 años de este paciente" en 5 líneas | Alto | Bajo |
| **Sugerencia de CIE-10** | A partir del texto de la nota | Medio | Bajo |
| **Alertas de seguridad farmacológica** | Alergias, interacciones, dosis pediátricas por peso, embarazo | Alto | Medio (requiere base de datos de medicamentos) |
| **Protocolos / guías de práctica clínica** | Plantillas de manejo para diabetes, hipertensión, control prenatal con recordatorios de estudios periódicos | Alto | Medio |
| **Atajos y snippets** | Texto frecuente con atajos de teclado | Medio | Bajo |
| **Modo tableta** | Interfaz táctil para consultorio | Medio | Medio |

> ⚠️ Toda función de IA debe: mostrarse como **sugerencia** (nunca firmar sola), registrar qué se generó y qué editó el médico, usar proveedores con acuerdos de privacidad adecuados para datos de salud y estar cubierta en el aviso de privacidad.

## 3. Operación y negocio

| Idea | Descripción | Impacto | Esfuerzo |
|------|-------------|:-------:|:--------:|
| **Predicción de no-shows** | Modelo que estima probabilidad de inasistencia y sugiere sobrecupo o recordatorio extra | Alto | Medio |
| **Lista de espera inteligente** | Ofrece automáticamente los huecos liberados | Alto | Bajo |
| **Pronóstico de demanda de inventario** | Compras sugeridas según estacionalidad (temporada de influenza) | Medio | Medio |
| **Tablero en vivo en TV para dirección** | Indicadores del día en tiempo real | Medio | Bajo |
| **Membresías / planes de salud** | Ingreso recurrente predecible | Alto | Medio |
| **Programa de referidos** | Médicos externos que envían pacientes y reciben seguimiento/comisión | Medio | Medio |
| **Campañas de salud segmentadas** | "Pacientes diabéticos sin HbA1c en 6 meses" → invitación a estudio (con consentimiento) | Alto | Medio |
| **Multiempresa / franquicia** | Vender el sistema como SaaS a otras clínicas | Muy alto | Alto |

## 4. Laboratorio y farmacia

| Idea | Descripción | Impacto | Esfuerzo |
|------|-------------|:-------:|:--------:|
| **Toma a domicilio con app** | Rutas, check-list, firma, cobro en sitio | Alto | Medio |
| **Tienda en línea de check-ups** | Compra de paquetes de laboratorio en el sitio web | Alto | Medio |
| **QR de autenticidad en resultados** | Valida que el PDF no fue alterado | Medio | Bajo |
| **Sensores de temperatura IoT** | Monitoreo de refrigeradores de vacunas/reactivos con alertas | Medio | Medio |
| **Entrega a domicilio de farmacia** | Pedido por WhatsApp, cobro en línea | Medio | Medio |

## 5. Técnicas

| Idea | Descripción |
|------|-------------|
| **PWA con modo offline limitado** | Agenda del día y consulta de expedientes recientes ante caída de internet |
| **API FHIR pública** | Integración con aseguradoras, apps de salud y otras instituciones |
| **Arquitectura orientada a eventos** | Facilita automatizaciones (al liberarse un resultado crítico → notificar) |
| **Feature flags por sede** | Activar módulos gradualmente |
| **Datos sintéticos realistas** | Para desarrollo, demos y capacitación sin exponer pacientes reales |
| **Ambiente de capacitación** | Copia con datos ficticios para entrenar personal nuevo |

## 6. Top 5 recomendado tras el MVP

1. **Recordatorios y confirmación por WhatsApp con botones** → impacto directo en no-shows e ingresos.
2. **Portal del paciente con resultados** → reduce llamadas y visitas solo para recoger resultados.
3. **Nota clínica asistida por IA** → el mayor ahorro de tiempo para médicos; diferenciador fuerte.
4. **Lista de espera inteligente** → aprovecha cada hueco de agenda.
5. **Membresías / paquetes** → ingreso recurrente.
