# ADR-001 · Monolito modular con eventos de dominio y outbox

- **Estado**: Aceptado
- **Fecha**: 2026-12-14
- **Relacionado con**: analisis/14, analisis/18 (DEC-01), RNF-18

## Contexto

- Un solo desarrollador, MVP en 4–5 meses, presupuesto ajustado.
- Volumen bajo (~100 consultas/día, 2 sedes).
- Hay flujos que deben ser **atómicos entre áreas**: check-in (agenda + caja + expediente), pago (caja + agenda), firma (expediente + firma).
- Hay efectos que dependen de terceros y pueden fallar: WhatsApp, CFDI, sellos de tiempo.
- A futuro: más módulos (farmacia, laboratorio, imagen) y posible SaaS.

## Decisión

1. **Un monolito NestJS** dividido en módulos de dominio con un esquema de BD por módulo y una API pública (`index.ts`) por módulo. Las fronteras se verifican en CI con `eslint-plugin-boundaries`.
2. **Un solo artefacto** (imagen Docker) que corre en dos modos: `api` (HTTP) y `worker` (colas, outbox, cron).
3. Comunicación entre módulos:
   - **Síncrona** (llamada a la API pública dentro de la misma transacción) cuando el resultado se necesita para responder o cuando el cambio debe ser atómico.
   - **Eventos de dominio** con **outbox transaccional** (`plataforma.outbox`) para reacciones posteriores y para todo efecto externo. Entrega al menos una vez; handlers idempotentes con `outbox_consumo`.
4. Las colas (BullMQ sobre Redis) se usan para el trabajo hacia afuera (envío de WhatsApp, timbrado, PDF), no como fuente de verdad de los eventos.

## Alternativas consideradas

| Opción | Pros | Contras |
|--------|------|---------|
| **Monolito modular** ✅ | Simple de desarrollar, probar y desplegar; ACID entre módulos; un solo desarrollador lo domina | Escala como un todo (irrelevante con este volumen); requiere disciplina en las fronteras |
| Microservicios | Escala y despliegue independientes | Transacciones distribuidas, más infraestructura, observabilidad compleja; inviable para una persona |
| Monolito sin módulos | Lo más rápido al inicio | Se vuelve inmantenible; impide separar partes después |
| Eventos solo en memoria (EventEmitter) | Sin tablas extra | Se pierden eventos si el proceso cae entre el commit y el envío |

## Consecuencias

- ✅ Check-in, pagos y firma son todo o nada.
- ✅ Ningún WhatsApp, CFDI o sello se pierde ni se ejecuta por un cambio que no se confirmó.
- ✅ Un módulo (por ejemplo, el conector de laboratorio) puede extraerse a un servicio más adelante sin cambiar a quienes publican sus eventos.
- ⚠️ Los handlers deben ser idempotentes: se prueba en integración.
- ⚠️ Hay latencia de segundos entre un evento y su efecto (aceptable: los efectos son notificaciones y documentos).
- ⚠️ El outbox debe monitorearse (eventos pendientes o en error → alerta).
