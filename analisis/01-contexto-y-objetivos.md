# 01 · Contexto y objetivos

## 1. Problema que se busca resolver

Los centros médicos pequeños y medianos suelen operar con una mezcla de agendas en papel o Excel, expedientes físicos, sistemas aislados (uno para farmacia, otro para laboratorio, otro para facturación) y mucha comunicación por WhatsApp. Esto provoca:

- **Pérdida de información clínica**: expedientes incompletos, ilegibles o extraviados; el médico no ve los resultados de laboratorio ni lo que se surtió en farmacia.
- **Citas mal gestionadas**: empalmes, inasistencias (no-shows) del 15–30 %, huecos en la agenda que no se aprovechan.
- **Fugas de dinero**: servicios prestados que no se cobran, medicamentos que salen sin receta o sin registro, caducidades no controladas.
- **Riesgo regulatorio**: incumplimiento de la NOM-004 (expediente clínico), del control de medicamentos controlados (COFEPRIS) y de la ley de protección de datos personales.
- **Cero visibilidad para la dirección**: no hay indicadores confiables de productividad, ocupación o rentabilidad por área o médico.

## 2. Tipología de centro médico (a confirmar)

El sistema debe diseñarse modular porque "centro médico" puede significar cosas muy distintas:

| Tipo | Características | Módulos clave |
|------|-----------------|---------------|
| **A. Clínica de consulta externa** | Varios consultorios, especialistas, sin camas | Agenda, expediente, caja, farmacia básica |
| **B. Centro médico con servicios auxiliares** | Consulta + laboratorio + imagen + farmacia | Todo lo anterior + laboratorio + imagenología + inventario |
| **C. Hospital pequeño / clínica con internamiento** | Urgencias, hospitalización, quirófano, camas | Todo lo anterior + ADT (admisión/alta/traslado), enfermería, cuenta hospitalaria |
| **D. Red de clínicas** | Varias sucursales | Todo lo anterior + multisede, inventario por almacén, reportes consolidados |

✅ **Confirmado (v0.2)**: CMP es **tipo B + D**: consulta de especialidades con laboratorio, imagen y farmacia, en **2 sedes** (4–5 en 2–3 años). **No** es tipo C (sin hospitalización ni quirófano). Multisede activo desde el MVP; multi-tenant preparado para un posible SaaS.

## 3. Objetivos de negocio

| ID | Objetivo | Métrica de éxito sugerida |
|----|----------|---------------------------|
| OB-01 | Centralizar la información clínica del paciente en un expediente único | 100 % de consultas registradas en el expediente electrónico |
| OB-02 | Reducir inasistencias a citas | Bajar no-shows a < 10 % con recordatorios automáticos |
| OB-03 | Aumentar la ocupación de agenda | Ocupación de consultorios > 80 % |
| OB-04 | Controlar inventario de farmacia y laboratorio | Merma por caducidad < 1 % del valor de inventario |
| OB-05 | Evitar fugas de ingreso | 100 % de servicios prestados ligados a un cargo |
| OB-06 | Cumplir normatividad | Expediente conforme a NOM-004; bitácora de accesos auditable |
| OB-07 | Dar visibilidad a dirección | Tablero diario de ingresos, ocupación y productividad |
| OB-08 | Mejorar la experiencia del paciente | Tiempo de espera en sala < 20 min; resultados disponibles en línea |

## 4. Objetivos del sistema (alto nivel)

1. Ser la **fuente única de verdad** del paciente: datos, historia clínica, citas, estudios, recetas, pagos.
2. Seguir el **flujo real del paciente**: llega → se registra → consulta → recibe órdenes (lab, imagen, receta) → paga → se surte → regresa con resultados.
3. Trazar **quién hizo qué y cuándo** sobre cualquier dato clínico.
4. Funcionar en **navegador** (sin instalar nada) desde recepción, consultorios, farmacia y laboratorio, y desde el móvil para pacientes y médicos.

## 5. Flujo maestro del paciente (visión end-to-end)

```
 [Paciente]                                   
     │ agenda (web / teléfono / WhatsApp / recepción)
     ▼
 [Cita agendada] ──recordatorio 24h──► [Confirmada / Cancelada → lista de espera]
     │
     ▼ llega
 [Recepción: check-in] ── valida datos / convenio / anticipo
     │
     ▼
 [Enfermería: triage / signos vitales]
     │
     ▼
 [Consulta médica] ── nota médica, diagnóstico CIE-10
     ├──► Receta electrónica ──────► [Farmacia: dispensación]
     ├──► Orden de laboratorio ────► [Laboratorio: toma → proceso → validación → resultado]
     ├──► Orden de imagen ─────────► [Imagenología: estudio → interpretación]
     ├──► Interconsulta / referencia
     └──► Próxima cita
     │
     ▼
 [Caja: cobro de consulta, estudios, medicamentos] ── CFDI
     │
     ▼
 [Paciente recibe resultados en portal / app] ──► [Médico es notificado] ──► seguimiento
```

## 6. Partes interesadas (stakeholders)

- **Dirección / dueños**: rentabilidad, control, cumplimiento.
- **Dirección médica**: calidad de la atención, protocolos, expediente.
- **Médicos**: rapidez para documentar, acceso a historial y resultados.
- **Enfermería**: signos vitales, aplicación de medicamentos, hojas de enfermería.
- **Recepción / call center**: agenda ágil, registro rápido.
- **Farmacia**: control de inventario, recetas, controlados.
- **Laboratorio**: flujo de muestras, resultados, control de calidad.
- **Administración / contabilidad**: cobranza, facturación, aseguradoras, compras.
- **Pacientes**: citas fáciles, resultados en línea, pagos, privacidad.
- **Autoridades**: COFEPRIS, Secretaría de Salud, SAT, INAI/autoridad de datos.

## 7. Supuestos generales

1. País: México, Baja California (frontera). Monedas: **MXN y USD**. Idiomas: **español y, del lado del paciente, inglés**.
2. Uso principalmente web; conectividad a internet estable en el centro.
3. Volumen confirmado: 18 consultorios, 22 médicos, 85–110 consultas/día, 70–90 estudios de laboratorio/día, 25–35 estudios de imagen/día.
4. El centro tiene catálogos de servicios y precios que se pueden migrar (además de pacientes, citas, 3 años de resultados de laboratorio e inventario).
5. Modelo mixto: pocos médicos en nómina; la mayoría externos (% de la consulta, renta + % u honorario por acto) que **facturan a su nombre**.
