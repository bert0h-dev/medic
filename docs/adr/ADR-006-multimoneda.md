# ADR-006 · Multimoneda: una moneda por cuenta, pagos convertidos

- **Estado**: Aceptado
- **Fecha**: 2026-12-14
- **Relacionado con**: analisis/18 (RF-INT-04 a 06, DEC-05), arquitectura/02 §4.10, P-04

## Contexto

CMP atiende pacientes de EE. UU. que pagan en dólares, y mexicanos que pagan en pesos, a veces con pagos mixtos (dólares en efectivo + tarjeta en pesos). El CFDI admite una sola moneda por comprobante, con `TipoCambio`. El corte de caja debe cuadrar el efectivo por moneda.

## Decisión

1. **Las listas de precios tienen moneda** (p. ej., "Público MXN", "Público USD"). El paciente tiene una lista de precios asignada.
2. **Cada cuenta tiene una sola moneda**, la de la lista del paciente al abrirla. Todos sus cargos están en esa moneda.
3. **Los pagos pueden venir en cualquier moneda**: cada `pago_forma` guarda `moneda`, `monto`, `tipo_cambio` y `monto_en_moneda_cuenta`. La aplicación a cargos siempre se hace en la moneda de la cuenta.
4. **Tipo de cambio diario** en `caja.tipo_cambio` (fuente configurable: FIX de Banxico automático o captura manual). El cajero puede usar otro con permiso, y queda registrado.
5. **Cálculo**: `decimal.js`, 6 decimales intermedios, redondeo bancario a 2 decimales por línea. El cambio a entregar se calcula en la moneda que el cajero elija.
6. **CFDI** en la moneda de la cuenta; si es USD, con `TipoCambio` del día del pago.
7. **Corte de caja** por moneda física (efectivo MXN, efectivo USD) y por forma de pago.
8. Reportes financieros: en la moneda original y **convertidos a MXN** con el tipo de cambio del pago, para tener totales.

## Alternativas consideradas

| Opción | Pros | Contras |
|--------|------|---------|
| Todo en MXN; USD solo como forma de pago | Lo más simple | Precios en USD inestables para turistas; facturas en MXN que no quieren |
| Cargos en distintas monedas en la misma cuenta | Máxima flexibilidad | Totales ambiguos, CFDI por moneda, cortes complejos |
| **Una moneda por cuenta, pagos convertidos** ✅ | Totales claros; CFDI directo; pagos mixtos posibles | Si el paciente cambia de lista, es otra cuenta |

## Consecuencias

- ✅ El modelo soporta turismo médico sin complicar a los pacientes locales.
- ✅ Cada pago es auditable con su tipo de cambio.
- ⚠️ Definir con administración la fuente del tipo de cambio y si los precios en USD son fijos o se derivan de MXN (P-04).
- ⚠️ Las pruebas unitarias de conversión y redondeo son obligatorias (casos con centavos y cambio).
