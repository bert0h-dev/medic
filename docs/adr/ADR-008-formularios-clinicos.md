# ADR-008 · Formularios clínicos con JSON Schema versionado

- **Estado**: Aceptado
- **Fecha**: 2026-12-14
- **Relacionado con**: RF-ECE-03, 04, 06, 09; analisis/13 (D-09); arquitectura/02 §4.8

## Contexto

CMP tiene 11 especialidades, varias con formularios propios (gineco-obstetricia, pediatría, oftalmología, odontología, psicología). Los médicos piden plantillas por padecimiento. Si cada formulario fuera una tabla y una pantalla programada, un solo desarrollador no terminaría el MVP, y cada cambio de formulario exigiría una migración.

Por otro lado, las notas firmadas deben conservar exactamente el formato con el que se capturaron, aunque la plantilla cambie después.

## Decisión

1. Cada formulario es una **plantilla** con:
   - `esquema`: **JSON Schema (draft 2020-12)** que define campos, tipos, obligatorios y rangos.
   - `ui_esquema`: diseño (secciones, orden, tipo de control, ayudas, textos es/en).
2. Las plantillas están **versionadas**: una versión `publicada` es inmutable; un cambio crea la versión `n+1`.
3. La nota guarda `plantilla_id` (que identifica la versión exacta) y su `contenido jsonb`. Se valida con **Ajv** en el backend al guardar y al firmar.
4. Los **datos que se consultan o grafican** no viven solo en el JSON: signos vitales, diagnósticos CIE-10, alergias y recetas tienen tablas propias. La plantilla los incluye como "bloques estructurados" que escriben en esas tablas.
5. El frontend tiene un **renderizador propio** con los componentes de shadcn/ui (texto, número con unidad, opciones, casillas, fecha, tablas repetibles, texto largo con *snippets*) y un mecanismo de **componentes especiales** registrados por nombre (`odontograma`, `curva_crecimiento`, `refraccion`), que llegan en la fase 2.
6. `texto_plano` (generado al firmar) alimenta la búsqueda y el PDF.
7. En el MVP, el editor de plantillas es JSON con vista previa, para uso del desarrollador o de un usuario avanzado. Un editor visual queda para después.

## Alternativas consideradas

| Opción | Pros | Contras |
|--------|------|---------|
| **JSON Schema + renderizador propio** ✅ | Estándar, validable en ambos lados, sin migraciones por formulario, versionado simple | El renderizador hay que construirlo (acotado a ~10 tipos de control) |
| Una tabla y una pantalla por formulario | Datos totalmente relacionales | Inviable en tiempo; migración por cada cambio |
| Librería de formularios dinámicos (react-jsonschema-form, JSON Forms) | Ya existe | Estética y control difíciles de ajustar a shadcn y a la captura rápida; se puede evaluar como base del renderizador |
| Texto libre únicamente | Rapidísimo | No cumple la estructura de la NOM-004; sin datos para indicadores |

## Consecuencias

- ✅ Agregar o ajustar un formulario es publicar una versión nueva, sin desplegar código.
- ✅ Las notas antiguas se muestran siempre con su versión original.
- ⚠️ Los reportes sobre campos dentro del JSON usan expresiones `jsonb` (aceptable con este volumen); un campo muy consultado se promueve a una tabla estructurada.
- ⚠️ Los componentes especiales (odontograma, etc.) siguen siendo código: se planean en la fase 2.
