# ADR-009 · Migración de datos por etapas con área de preparación (staging)

- **Estado**: Aceptado
- **Fecha**: 2026-12-14
- **Relacionado con**: analisis/18 (respuesta 4), RNF-24, P-10, arquitectura/04 §8

## Contexto

Hay que migrar desde sistemas pobres y heterogéneos:

| Dato | Origen | Cuándo |
|------|--------|--------|
| Pacientes (demográficos) | Sistema local de agenda | MVP (semana 20) |
| Citas históricas | Sistema local de agenda | MVP |
| Historial de consultas | Notas en Word/PDF | MVP |
| Catálogo de servicios y precios | Sistema local / Excel | Fase 0–1 |
| Inventario de farmacia | Punto de venta básico | Fase 3 |
| Resultados de laboratorio (3 años) | Software del analizador + hojas de cálculo | Fase 4 |

Es previsible encontrar duplicados, teléfonos mal capturados, nombres con y sin acentos, y CURP faltantes.

## Decisión

1. **Por etapas**: cada conjunto de datos se migra cuando su módulo entra en producción, no todo al inicio.
2. **Esquema `staging`** (fuera de RLS, solo accesible al rol de migración) donde se cargan los archivos crudos (CSV/Excel) tal cual.
3. **Importadores en `tools/migracion/`** (TypeScript, reutilizando los esquemas Zod y los servicios de dominio) que:
   - normalizan (nombres, teléfonos a E.164, fechas, CURP),
   - detectan duplicados con las mismas reglas que el sistema (CURP, nombre + fecha de nacimiento, teléfono),
   - **cargan mediante los servicios de dominio** (no con `INSERT` directo), para respetar folios, auditoría y reglas,
   - marcan cada registro con `origen = 'migracion'` y el identificador del sistema anterior.
4. **Notas en Word/PDF**: no se convierten a notas estructuradas. Se adjuntan como `documento_clinico` de tipo `nota_historica`, ligadas al paciente y con la fecha del documento (tomada del nombre o de los metadatos del archivo, o capturada).
5. **Ciclo de validación**: reporte de errores y duplicados en Excel para que el cliente corrija → nueva carga. Al menos **2 ensayos completos** en `pruebas` antes de la carga final.
6. **Conciliación**: conteos origen vs. destino, muestreo aleatorio revisado por personal de CMP y firma de conformidad.
7. **Carga final** en una ventana acordada (fin de semana), con congelamiento del sistema anterior a partir de ese momento (queda como consulta de solo lectura).

## Alternativas consideradas

| Opción | Pros | Contras |
|--------|------|---------|
| **Por etapas, con staging y servicios de dominio** ✅ | Datos limpios y consistentes con las reglas; menor riesgo; aprovecha el código existente | Más lenta que un volcado directo |
| Volcado SQL directo | Rápido | Se saltan reglas, auditoría y folios; datos sucios dentro |
| No migrar el historial (empezar de cero) | Lo más barato | Los médicos pierden contexto; incumple el resguardo del expediente |

## Consecuencias

- ✅ Los datos migrados se comportan igual que los nuevos (búsqueda, duplicados, bitácora).
- ⚠️ Se necesita tiempo del cliente para revisar los reportes de errores: se planea en el cronograma (semanas 17–20).
- ⚠️ La migración de laboratorio requiere mapear analitos y unidades del analizador al catálogo (P-10); se hará en la fase 4.
