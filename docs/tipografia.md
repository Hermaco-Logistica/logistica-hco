# Tipografía

Referencia de qué fuente usa `logistica-hco`, cómo se carga y qué hay que saber al tocarla. Las medidas citadas son de desarrollo, con el arnés sintético (datos inventados), en Chrome sobre Windows.

## 1. Qué se usa
- **Inter**, variable (eje de peso `wght`), subconjunto latino de Fontsource. Solo la versión vertical: **no hay cursiva real**.
- Archivo: `public/fonts/inter-latin-wght-normal.woff2`, **48.256 bytes**, SHA-256 `3100E775E8616CD2611BEECFA23A4263D7037586789B43F035236A2E6FBD4C62`.
- Licencia: SIL Open Font License 1.1, © The Inter Project Authors, en `public/fonts/LICENSE-Inter.txt` (viaja con el archivo).
- Autoalojada: no se pide nada a un CDN. Antes de esta fase Inter solo estaba nombrada en una pila y cada equipo mostraba la primera fuente que tuviera (en Windows, Segoe UI).

## 2. Cómo se carga
| Pieza | Dónde | Detalle |
| --- | --- | --- |
| `@font-face` | `src/styles/fuentes.css` (importado desde `src/index.css`) | pesos `100 900`, `font-style: normal`, `font-display: swap`, **sin `unicode-range`** |
| Precarga | `index.html` | `<link rel="preload" … as="font" type="font/woff2" crossorigin>`; el `crossorigin` es obligatorio aunque sea el mismo origen |
| Caché | `netlify.toml` | `[[headers]]` para `/fonts/*`: `Cache-Control: public, max-age=31536000, immutable` |
| Prueba | `src/styles/fuentes.test.js` | el archivo declarado existe en `public/`, el preload apunta a él y `font-weight`, `swap`, la ausencia de `unicode-range` y la pila no cambian sin avisar |

Sin `unicode-range`, los caracteres que el archivo no trae caen a la **siguiente fuente de la pila**, no salen cuadros vacíos.

## 3. Fuentes de reserva
Inter mide entre un 4 % y un 8 % más que Segoe UI. Mientras el archivo carga (o si no carga) se ve una reserva; para que la página salte poco al cambiar, `fuentes.css` declara dos copias ajustadas con `size-adjust`, `ascent-override` y `descent-override`:

| Familia | Base local | `size-adjust` | `ascent-override` | `descent-override` |
| --- | --- | --- | --- | --- |
| `Inter Reserva Segoe` | Segoe UI (un archivo por peso: 400, Semibold, Bold, Black) | 106 % | 91,4 % | 22,7 % |
| `Inter Reserva Arial` | Arial (normal y negrita) | 106,3 % | 91,2 % | 22,7 % |

Medido con la fuente bloqueada: la desviación mediana del ancho de los textos respecto de Inter es de **1,0 % a 1,3 %** (percentil 90: 3,2 % a 4,1 %) frente a 5,3 % a 6,2 % con Segoe UI sin ajustar, y ningún texto cambia de línea al llegar Inter. No hay ajuste para Helvetica Neue (no se pudo medir).

## 4. Variables
- **`--font-sans`** (`src/styles/tokens.css`, dentro de `@theme static`) es la vigente: `"Inter", "Inter Reserva Segoe", "Inter Reserva Arial", "Segoe UI", "Helvetica Neue", Arial, sans-serif`. La leen `body` y `.tf-app-shell` (`src/index.css`), `src/views/seguimiento/prorrogas.css` y la utilidad `font-sans` de Tailwind.
- **`--tf-font-sans`** (`src/index.css`) conserva la pila anterior pero **ya no la lee ningún estilo**; se borrará en otro commit.
- `font-mono` sigue siendo la monoespaciada por defecto de Tailwind (no se declara en ningún tema).

## 5. Pesos
El archivo cubre 100 a 900, así que `font-black` (900) es Black de verdad. El documento de estilo permite 400, 500 y 600, pero el código usa `font-bold` y `font-black` en cientos de sitios: la limpieza de pesos es una fase aparte.

## 6. Límites conocidos
- **Caracteres que el archivo no trae:** `→ ✓ ≤ ≥ ≈ ▾ ★ ✕ ✗ ⚠ ↕ ↗ ◷` (y un carácter combinante dentro de una expresión regular). Se pintan con la fuente siguiente de la pila. Las flechas de la interfaz son iconos SVG de `lucide-react`, no texto. Sí están cubiertos tildes, ñ, `¿ ¡ ÷ $ % · — – … ° ± ×` y `↑ ↓ −`.
- **Cursiva sintética:** Chrome inclina el texto y la punta de la última letra puede **sobresalir de la caja**: 3,5 px en el logo con `text-xl font-black italic` (1,7 px con la cursiva real de Segoe UI). Si el elemento lleva `truncate` y su caja mide justo el texto, esa punta se recorta. Patrón: **`pr-1`** en el enlace (`src/App.jsx` encabezado móvil y `src/components/Sidebar.jsx` menú móvil). Otros textos con `italic` y `truncate` no se recortan con los datos del arnés (por ejemplo el título de la OC en `GestionOC.jsx`, cuya caja la fija la etiqueta del proveedor), pero podrían hacerlo con otros datos.
- **Cómo actualizar el archivo:** la caché es de un año y `immutable`, así que un archivo nuevo **debe tener otro nombre** (por ejemplo `inter-latin-wght-normal-v2.woff2`). Pasos: copiar el archivo y la licencia a `public/fonts/`; cambiar el nombre en `fuentes.css` y en el preload de `index.html` (la prueba comprueba que coincidan); actualizar el tamaño y el SHA-256 de la sección 1; volver a medir los valores de reserva (sección 3) y las pantallas anchas.

## 7. Pendientes de verificar
- macOS y la reserva de Arial en la práctica (solo se midió en Windows con Segoe UI).
- La cabecera `Cache-Control` de `/fonts/*` contra Netlify real: tras el primer despliegue, abrir la pestaña Network del navegador, elegir la respuesta del `.woff2` y comprobar `public, max-age=31536000, immutable`.
- **Cifras:** la utilidad de cifras (Inter con `tabular-nums`, en lugar de `font-mono` en las cifras de Análisis) es **otra fase**; hoy las cifras siguen en monoespaciada.

## 8. Regla para quien programe
**No se baja el tamaño de la fuente en toda la app.** Si Inter hace que un texto desborde, se deja que pase a dos líneas (`line-clamp-2 break-words`, `flex-wrap`) o se ensancha un poco su contenedor (por ejemplo, menos relleno horizontal en una tabla). Un nombre o un título no debe recortarse con `truncate` salvo que el recorte sea intencional.
