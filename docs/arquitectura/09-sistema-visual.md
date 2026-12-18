# 09 · Sistema visual

Brief del cliente: elegante y moderno, colores claros, acentuaciones lavanda `#7C3AED`, tema claro y oscuro, y colores semánticos iguales en todos los módulos. Los tokens viven como variables CSS en `apps/web/src/estilos.css`; los componentes usan solo las utilidades de Tailwind derivadas de ellos (`bg-superficie`, `text-secundario`, `border-borde`, `text-peligro-texto`…), nunca hex sueltos. La única excepción es el QR del 2FA, que siempre es oscuro sobre blanco para que los lectores lo reconozcan.

## 1. Tokens base

| Token | Claro | Oscuro |
|-------|-------|--------|
| `fondo` | `#FAF9FC` | `#15131B` |
| `superficie` | `#FFFFFF` | `#1D1A25` |
| `elevada` (menús, diálogos) | `#FFFFFF` | `#25212F` |
| `texto` | `#1C1A24` | `#ECEAF2` |
| `secundario` | `#6B6680` | `#A19CB3` |
| `borde` | `#E7E4EE` | `#2E2A39` |
| `acento` (relleno de botones) | `#7C3AED` | `#7C3AED` |
| `acento-texto` (texto e íconos) | `#6D28D9` | `#B79CFA` |
| `acento-suave` (fondos activos, hover) | `#EFE9FD` | `#2A2140` |
| `sobre-acento` | `#FFFFFF` | `#FFFFFF` |

El anillo de foco es lavanda (`acento` en claro, `acento-texto` en oscuro).

## 2. Colores semánticos

Iguales para todo el sistema. El relleno y el borde (`--exito`, `--advertencia`, `--peligro`, `--info`) son los canónicos del cliente y no cambian con el tema; `-suave` es el fondo tenue y `-texto` el color de texto con contraste AA sobre su fondo suave.

| Semántico | Canónico | Uso | suave claro / oscuro | texto claro / oscuro |
|-----------|----------|-----|----------------------|----------------------|
| `exito` | `#16A34A` | Confirmaciones | `#EAF7EF` / `#12301D` | `#166534` / `#4ADE80` |
| `advertencia` | `#D97706` | Requiere atención (bloqueos, límites, datos que no se repetirán) | `#FDF5E6` / `#3A2A0E` | `#92400E` / `#FBBF24` |
| `peligro` | `#DC2626` | Errores y acciones destructivas (`destructive` de shadcn) | `#FDECEC` / `#3F1618` | `#B91C1C` / `#F87171` |
| `info` | `#1E40AF` | Avisos neutros | `#E8EDFB` / `#16224A` | `#1E40AF` / `#93B4F5` |

El componente `Aviso` (`componentes/ui/aviso.tsx`) expone las cuatro variantes; `peligro` se anuncia con `role="alert"` y el resto con `role="status"`.

Contraste (texto normal, mínimo 4.5:1): texto sobre fondo 16.4 / 15.4; secundario sobre fondo 5.2 / 6.9; textos semánticos sobre su fondo suave entre 5.6 y 10 (claro) y entre 5.7 y 8.3 (oscuro); blanco sobre `#7C3AED` 5.7.

## 3. Tipografía

Una sola familia: **Instrument Sans** variable, auto-hospedada con `@fontsource-variable/instrument-sans` (sin CDN). Escala: 13 / 14 / 16 / 20 / 28 / 40 px (`text-xs`, `sm`, `base`, `xl`, `3xl`, `5xl`). Cuerpo 14, títulos de página 28 semibold, secciones 20 semibold, etiquetas 14 medium. Horas, números y códigos llevan `tabular-nums` (clase `num`). No se usan etiquetas en mayúsculas con tracking ni "eyebrows" sobre los títulos.

## 4. Radios, sombras y movimiento

- Radios: 6 px controles (`rounded-control`), 10 px paneles y tarjetas (`rounded-panel`), completo solo en avatar e insignias.
- Sombras: solo en menús flotantes y cajón/diálogos (`shadow-flotante`); la jerarquía va por borde y superficie.
- El único elemento visualmente audaz es el panel del login (líneas de contorno ondulantes en lavanda); el resto es sobrio.
- Una sola animación de entrada (el trazo de las olas del login). `prefers-reduced-motion` desactiva animaciones y transiciones.

## 5. Tema

Claro, oscuro o sistema, con selector en la barra superior. Se guarda en `localStorage` (`medic.tema`) y un script en `index.html` aplica la clase `dark` antes de pintar para evitar el parpadeo.

## 6. Patrones de administración (3.5)

Componentes en `componentes/ui/` (shadcn sobre radix-ui, solo tokens): `Dialogo`, `Tabla`, `Insignia`, `Casilla`, `CampoSelect` (select nativo con el estilo de `Campo`).

- **Navegación secundaria**: pestañas subrayadas bajo el título de la página (`Link` por ruta, la activa con borde y texto `acento`); solo aparecen las secciones que los permisos del usuario abren. Cada sección repite su guard en el router.
- **Tabla**: un panel (`rounded-panel`, borde, `superficie`) con encabezado en `secundario` sin mayúsculas y filas separadas por `borde`; el nombre de la fila es el enlace a su detalle (`acento-texto`) y las acciones de fila son enlaces de texto a la derecha. En móvil se ocultan las columnas secundarias o la tabla se desplaza en horizontal; nunca se parte el contenido. Estados de la consulta: cargando (`role="status"`), error con `Aviso` y "Reintentar", y vacío con dirección ("Aún no hay servicios. Agrega el primero.") en un panel punteado.
- **Insignias** (únicas con radio completo): estado `exito` (activo, vigente), `advertencia` (bloqueado), `neutra` (inactivo, sistema) y `acento` para roles. Rol y sede van en una sola insignia con divisor ("Recepción | Rosarito"), sin punto medio.
- **Formularios**: en diálogo (`Dialogo`) con título, campos en rejilla de dos columnas, errores de validación bajo cada campo (`aria-invalid`, borde `peligro`) y el error de la API en un `Aviso` arriba. La validación usa los mismos esquemas Zod de `@medic/shared` que la API.
- **Diálogo de confirmación**: título con el verbo ("Bloquear usuario"), un párrafo que explica el efecto concreto (p. ej. "se cerrarán todas sus sesiones"), botón secundario "Cancelar" y el botón de la acción (`peligro` si es destructiva o corta el acceso). Si la API rechaza, el error aparece dentro del diálogo y este no se cierra. Las acciones sobre la propia cuenta se deshabilitan con una nota.
- **Valor de una sola vez** (contraseña temporal): diálogo bloqueado (sin cierre por fuera ni con Escape, sin "x") con `Aviso` de advertencia "Esta es la única vez que la verás", el valor en monoespaciado con botón "Copiar" y un único botón de salida ("Ya la entregué"). El valor vive solo en el estado del componente: no se guarda en la caché de consultas ni se registra.
- **Montos y tasas**: texto decimal validado con el esquema compartido (nunca `number`), mostrado con `formatearDinero`; las tasas se guardan como fracción y se muestran como porcentaje convirtiendo cadenas (`lib/porcentaje.ts`).
