# Filtros

Componentes de `src/components/filtros/` (import: `from '../components/filtros'`). Son presentacionales: reciben `value` y `onChange` y **no** mueven el estado ni las claves de sesión o `localStorage` de la vista. La vista decide qué controles pinta según el rol.

## Componentes
| Componente | Props principales | `onChange` recibe |
| --- | --- | --- |
| `BarraFiltros` | `encabezado`, `busqueda`, `filtros`, `filas`, `busquedaAparte`, `limpiar`, `acciones`, `extremo`, `filtrosActivos`, `resultados`, `busquedaEnBarraMovil`, `tituloHoja` (por defecto "Filtros"), `className` | — |
| `FiltroBusqueda` | `value`, `onChange`, `placeholder`, `ariaLabel`, `etiqueta` (rótulo de la fila en la hoja), `id` | texto |
| `FiltroSelect` | `value` (`''` = "Todos"), `onChange`, `opciones` (`string` o `{value,label}`), `prefijo`, `etiqueta`, `etiquetaTodos`, `sinTodos` (sin opción neutra: siempre hay un valor), `ariaLabel`, `peso` (peso en la rejilla de escritorio, 1 por defecto) | valor |
| `FiltroSegmentado` | `opciones [{value,label}]`, `value`, `onChange`, `ariaLabel`, `etiqueta`, `prefijo`, `valorNeutro`, `completo` (pista al ancho del contenedor), `peso`, `colapsable` (solo escritorio: si la celda no cabe se muestra como select sin "Todos"), `carrusel` (ver «Carrusel horizontal»; excluyente con `colapsable`) | valor |
| `FiltroPestanas` | `opciones [{id,label,cantidad?,punto?}]`, `value`, `onChange`, `sticky`, `recortar`, `flechas`, `prefijoId`, `ariaLabel` (ver «Pestañas pegadas» y «Carrusel horizontal») | id |
| `FiltroConmutador` | `activo`, `onChange`, `etiqueta`, `titulo`, `ariaLabel` | booleano nuevo |
| `BotonLimpiar` | `activos`, `onClick`, `etiqueta` (por defecto "Limpiar filtros") | — (no se pinta si `activos` ≤ 0; en la tarjeta móvil con búsqueda en la barra es un botón de icono de 44 px) |
| `ContadorResultados` | `total`, `filtrados`, `singular`, `plural`, `unidad` (por defecto "resultados"), `prefijo` ("Mostrando") | — |
| `BotonExportar` | `onClick`, `etiqueta`, `titulo`, `disabled` (modos: barra, hoja e `icono`; el modo lo decide el contexto de `BarraFiltros`) | — |
| `FiltroFechaCampo` | `texto`, `activo`, `expandido`, `onClick`, `onLimpiar`, `etiqueta`, `ariaLabel` | — |
| `FiltroFechas` | `value {desde,hasta}` (ISO), `onChange(rango)`, `porDefecto`, `etiqueta`, `ariaLabel`, `sinAccesos` (sin "Mes actual/Todas/Personalizado"), `max` (ISO, último día), `errorDesde`, `errorHasta` (mensajes bajo cada campo) | rango `{desde,hasta}` |
| `FiltroFechasContenedor` | `abierto`, `onCerrar`, `titulo`, hijos = calendario existente | — |
| `ListaOpciones` | `id`, `opciones`, `value`, `activo`, `onElegir`, `onActivar`, `alto` | opción |
| `CalendarioRango` | ver «Calendario de rango» | día |
| `ModalRango` | `desde`, `hasta`, `max`, `onAplicar({desde,hasta})`, `onCerrar` (ver «ModalRango») | rango |
| `PanelSugerencias` | `variante` (`producto` \| `linea`), `sugerencias`, `cargando`, `error`, `activo`, `textoCargando`, `textoVacio`, `textoAgregar`, `onActivar`, `onElegir`, `onAgregar` (ver «Sugerencias de autocompletar») | opción (`onMouseDown`) |

Internos: `MenuAnclado` (desplegable de escritorio), `FilaAcordeon` (fila de la hoja móvil), `useNavegacionOpciones` (teclado), `estilosCampo` (estados), `centrarEnCuerpo`, `contexto` (modo barra/hoja y acordeón).

## BarraFiltros
Es una `surface` (sin borde, sombra de reposo). Slots: `encabezado` (fila superior opcional) → `busqueda` → `filtros` → `limpiar` + `extremo` (bloque final). Cada control se pinta **una sola vez**.

### Escritorio: rejilla que ocupa todo el ancho
- Cada hijo declara su peso con `data-peso` (búsqueda 2, `FiltroSelect peso={1.4}` para "Resultado", el resto 1). **Ancho mínimo de un control de peso 1: 160 px.** El bloque `limpiar` + `extremo` (`data-bloque`) tiene un **ancho reservado fijo de 288 px**, siempre (invisible sin filtros activos): al aparecer "Limpiar (N)" no se mueve nada.
- `repartir()` (BarraFiltros.jsx) planifica las filas (mínimo de filas, equilibradas por carga mínima, el bloque nunca solo), reparte el espacio libre de cada fila entre los controles en proporción a su peso y lo traduce a pistas de ~4 px (`grid-template-columns: repeat(T, minmax(0,1fr))`, sin hueco de columna: los 8 px entre controles son el margen de 4 px de cada hijo). Cada fila cierra a ras del ancho. Se recalcula en cada render y con un `ResizeObserver` (sidebar abierto o plegado). Escribe en el DOM, sin estado.
- Medido en Chrome (ventana × sidebar abierto/plegado × 3, 4, 5 y 6 controles × Limpiar visible/oculto = 64 casos): suma de anchos + huecos − ancho interior = **0 px en todas las filas**; filas equilibradas (p. ej. 6 controles: 3 + 4 elementos con el bloque). "Resultado" mide de 236 a 464 px y la opción más larga real ("Cotización con anulaciones") cabe en una línea en todos los casos. **Actualización (F8d, commit `690ab5e`):** esa medición es del vocabulario anterior del filtro "Resultado" del dashboard de Análisis. Desde entonces el filtro tiene siete opciones (Ganada, Ganada parcial, Venta perdida, Rechazada, Anulada, En curso y Sin ítems) y la opción más larga es "Ganada parcial"; con ellas el selector mide 289,4 × 34 px a 1280 px, sin recorte ni desborde (arnés sintético, comprobado con cada valor del filtro). Su valor sigue guardándose en la sesión con la clave `analisis_resultado_filter`, pero un valor fuera de esas siete opciones se ve y se aplica como "Todos", no cuenta en "Filtros (N)" y se limpia al cargar.

- **Lista de solicitudes y filtros del dashboard (F8d, commit 12):** la lista aplica los filtros "Resultado" (`analisis_resultado_filter`) y "En seguimiento" (`analisis_seguimiento_filter`) del dashboard en todas las pestañas y, si hay alguno activo, muestra el aviso "Filtros del dashboard activos: ..." (`AvisoFiltrosDashboard`, sobre la lista) con el botón "Quitar filtros", que limpia las dos claves; sin filtros no se pinta nada.

### Escritorio con filas y búsqueda aparte (`filas`, `busquedaAparte`)
Para pantallas que piden un orden fijo (Prórrogas): `filas` es un arreglo de filas (cada una, un arreglo de nodos) apiladas con su ancho natural, sin la rejilla que estira. El bloque `limpiar` va al final de la última fila con su hueco SIEMPRE reservado (`w-44` con búsqueda aparte, `w-72` con el contador dentro). Con `busquedaAparte` la búsqueda es una segunda tarjeta (misma separación entre tarjetas) debajo de la de filtros, con el `extremo` (contador) a la derecha. El orden del DOM y del teclado es el visual (filas, luego búsqueda). En móvil las filas se aplanan dentro de la hoja.
- **Contadores sin duplicar:** "Filtros (N)" (`filtrosActivos`) cuenta solo lo que hay dentro de la hoja; "Limpiar (N)" cuenta todo, la búsqueda incluida. Con `busquedaEnBarraMovil` la tarjeta móvil lleva búsqueda, "Filtros (N)" y Limpiar, y la hoja contiene solo los filtros (repite "Limpiar (N)" en su cabecera con el mismo número). **Indicador visible en móvil:** con "Filtros (N)", N > 0 el botón se tiñe con los tokens de filtro activo del rol (`bg-filtro-activo`, texto `text-filtro-texto`, borde `border-primary`); sin filtros activos conserva su aspecto neutro (`border-border text-slate-600`). El alto y el borde son los mismos en ambos estados; solo cambia el ancho por el texto "(N)". Cada pantalla debe pasar `filtrosActivos` con lo que hay en la hoja (el orden también, si es distinto del inicial) y hacer que Limpiar cuente todo lo que limpia.
- **Tarjeta móvil con búsqueda en la barra (patrón):** UNA fila con el buscador (ancho mínimo 8,5 rem), "Filtros (N)" y "Limpiar" como botón de icono de 44 px (`BotonLimpiar` en modo `icono`, aria-label "Limpiar filtros (N)", el número como distintivo); su hueco de 44 px está SIEMPRE reservado. El contador va debajo, en una línea de altura fija (`h-4`, alineado a la derecha). La tarjeta no cambia de altura al aparecer Limpiar (medido a 393 × 852: 92 px con y sin filtros, en los 4 roles).
- **Segmentados:** la pista (`FiltroSegmentado`) es compacta (`w-max`), cubre todas las opciones y los botones comparten ancho; `completo` la lleva al ancho del contenedor.
- **Contador:** `ContadorResultados` recibe `singular` y `plural` ("1 registro", "0 registros"); helper `utils/pluralizar.js`.

### Móvil (< md): hoja inferior
La barra muestra "Filtros (N)" (`aria-haspopup`, `aria-expanded`, `aria-controls`) y `extremo`. Al tocarlo sube una hoja hecha con `Modal` (`variante="hojaInferior"`, `soloMovil`, `atraparFoco`, `ancho="completo"`): portal a `<body>`, `z-[100]`, fondo oscurecido que cierra al tocarlo, `surface-flotante`, alto máximo 85 dvh.
- Cabecera: tirador (solo visual), X, título y `limpiar` ("Limpiar (N)").
- Cuerpo con scroll interno (`data-hoja-cuerpo`) sobre `bg-background`, en bloques `surface-plana`: búsqueda arriba y `filtros` como filas de 44 px (etiqueta a la izquierda, valor a la derecha). Los controles saben dónde están por `ContextoFiltros`; en la hoja las etiquetas SÍ son visibles (`etiqueta`, por defecto el prefijo sin ":").
- Pie: `Button primary` "Ver N resultados" (prop `resultados`). Los filtros se aplican al instante; el botón solo cierra. No hay estado provisional.
- Cierre con X, pie, Escape o fondo; foco atrapado y devuelto al botón; scroll del fondo bloqueado. `useCerrarModal()` cierra con la animación de salida desde dentro.
- **Scroll táctil**: el cuerpo lleva `overflow-y: auto`, `overscroll-behavior: contain` y `touch-action: pan-y`; la cabecera y el pie son fijos (`shrink-0`). Un gesto vertical desplaza el cuerpo y no arrastra la página de detrás.
- **Hoja arrastrable** (`hojaArrastrable.js`, controlador imperativo): estados cerrada, compacta (altura natural, máx. 85 dvh) y completa (`calc(100dvh - max(env(safe-area-inset-top), 1rem))`). El tirador (`role="separator"`, enfocable, `aria-orientation`, `aria-valuenow` = % de la altura completa, `aria-valuetext`, `aria-label="Ajustar la altura de los filtros"`) y la cabecera se arrastran con Pointer Events y `setPointerCapture`; solo ellos llevan `touch-action: none` (los botones de la cabecera no inician arrastre; el cuerpo conserva su scroll).
  - Durante el arrastre la hoja sigue al dedo sin animación: por encima de la altura compacta cambia `height`, por debajo se desliza con `transform: translateY`; pasada la completa hay resistencia elástica (máx. 14 px, cabe en el margen superior). Una sola escritura por fotograma con `requestAnimationFrame` y sin leer el layout dentro del bucle (las medidas se toman al empezar). La velocidad usa `event.timeStamp` de los últimos 100 ms.
  - Al soltar: |v| > 0,5 px/ms manda la dirección (arriba → completa; abajo → compacta desde completa y cerrar desde compacta); si no, la posición más cercana entre cerrada, compacta y completa. Anima con `--anim-abrir` / `--anim-cerrar` (sin animación con `prefers-reduced-motion`, pero el arrastre funciona).
  - Teclado en el tirador: ↑ lleva a completa, ↓ a compacta y, desde compacta, cierra; X y Escape siguen cerrando.
  - Abrir una fila (opciones o calendario) lleva a completa y al cerrarla vuelve al estado previo. Cerrar arrastrando usa el mismo camino que la X (`useCerrarModal`, que retira la entrada del historial). El pie "Ver N resultados" sigue visible en ambos estados.
- **Botón atrás por capas** (`capasAtras.js`): cada capa abierta (hoja, fila, calendario) añade una entrada con `history.pushState({ ...history.state, filtros: nivel })` (react-router-dom 7, `BrowserRouter`: la URL no cambia). Un listener de `popstate` cierra la capa de arriba sin tocar el valor del filtro; el historial se **reconcilia** en vez de editarse en cada efecto: abrir una capa solo empuja una entrada si `history.state.filtros` es menor que el número de capas, cerrarla solo la quita de la pila, y un único `setTimeout(0)` por commit compara la profundidad con la pila y hace UN `history.go(-diferencia)` si sobran entradas (o completa con `pushState` si faltan); el `popstate` de un retroceso propio se ignora y la siguiente operación lo espera (el marcador caduca a los 500 ms). Motivo: `history.go` es asíncrono y resuelve su destino al llamarlo, así que un `go` seguido de un `pushState` en el mismo commit (doble montaje de StrictMode en desarrollo, cambio de una fila a otra del acordeón) dejaba el historial un nivel por debajo de la pila y el siguiente cierre retrocedía una entrada de más (salía de la pantalla). Pruebas en `capasAtras.test.jsx` (historial que imita a Chrome). Una entrada marcada tras recargar se retira al montar la barra.

## Select: combobox de solo selección (sin `<select>` nativo)
La lista desplegada del `<select>` la dibuja el navegador y no se puede estilizar, así que `FiltroSelect` sigue el patrón ARIA **select-only combobox** (W3C APG): botón `role="combobox"` (`aria-haspopup="listbox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, `aria-label`) y `ListaOpciones` (`role="listbox"`, opciones `role="option"` con `aria-selected`). El foco se queda en el botón. La firma no cambió: `value` y `onChange(valor)`.
- Teclado (`useNavegacionOpciones`): cerrado, ↓ ↑ Enter Espacio abren y una letra abre y salta; abierto, ↓ ↑ Inicio Fin AvPág RePág mueven, Enter y Espacio eligen, Escape cierra (sin llegar a la hoja ni al modal) y Tab cierra. Typeahead: el texto se reinicia a los 500 ms; repetir la misma letra recorre las opciones que empiezan igual. Al cerrar el foco vuelve al botón.
- Opción "Todos" (`esTodos`): aunque sea la actual no se pinta como selección (sin check ni color). Las opciones largas se recortan con puntos suspensivos y llevan `title`.
- **Escritorio**: `MenuAnclado` — portal a `<body>`, ancho mínimo igual al del campo (máx. 22 rem), alto máximo 320 px con scroll, *flip* hacia arriba si no cabe debajo y hay más sitio arriba, se reposiciona con scroll (en cualquier contenedor) y resize, el clic fuera lo cierra. Sin contorno: el campo abierto pierde el radio del lado que toca el menú y se lee como una pieza con él (mismo fondo, `bg-filtro-abierto`); el menú lleva `--shadow-menu` y un `clip-path` que no pinta nada del lado del campo.
- **Móvil (hoja)**: `FilaAcordeon` — la fila se despliega en línea con la misma `ListaOpciones`, altura animada con `grid-template-rows` (0fr → 1fr). **Solo una fila abierta a la vez** (`ContextoAcordeon`), calendario incluido (`FiltroFechasContenedor` se registra en el mismo acordeón). Al abrir, el cuerpo de la hoja centra la fila con un desplazamiento suave de ~220 ms (`centrarEnCuerpo`: solo `scrollTop`, sin `scroll-behavior` global). Elegir una opción cierra el acordeón y devuelve el foco a la fila.
- **Segmentado en la hoja**: criterio — con **3 opciones o menos** sigue siendo una fila con botones (un toque, nada que desplegar); con más, se despliega como acordeón con la misma lista.

## Sugerencias de autocompletar (`PanelSugerencias`)
Panel de sugerencias de los campos de autocompletar de Nueva RFQ y Nuevo Pedido (producto, marca y cliente). Vive junto a `FiltroSelect` (`components/filtros/PanelSugerencias.jsx`, exportado desde `index.js`) y **solo pinta**: la búsqueda, el debounce, el teclado, el cierre al perder el foco, el valor libre y «Agregar al catálogo» siguen en las vistas (`NuevaRFQ`, `NuevoPedido` y `NuevoPedidoMobileCard`), que deciden cuándo mostrarlo y le pasan los manejadores. El comportamiento actual está fijado por `views/vendedor/autocompletar.caracterizacion.test.jsx`.
- **Variantes:** `producto` (fila de 2 o 3 líneas: SKU a 14 px peso 600, nombre a 12 px `slate-500` en hasta 2 líneas y sin mayúsculas forzadas, «marca — categoría» a 11 px atenuado y solo la marca si no hay categoría, e insignia «local» con `<Etiqueta tono="apagado">`) y `linea` (una línea a 12 px peso 500, para marca y cliente). En las dos, la fila resaltada va de borde a borde, sin radio ni margen, con `bg-slate-100` (el mismo que `ListaOpciones`), sin separadores.
- **Estados, con el mismo estilo:** cargando (`cargando`, `textoCargando`), vacío (`textoVacio`), error (`error`, solo si no está cargando) y, en producto, el valor libre («Sin resultados. Se guardará como texto libre.») con la acción «Agregar "…" al catálogo» (`onAgregar`, solo se pinta con la lista vacía). Las opciones son `<button>` que eligen con `onMouseDown`: así el `onBlur` del campo no cierra el panel antes de elegir.
- **Tokens:** `bg-filtro-abierto` (fondo, el mismo del campo abierto y del menú de `FiltroSelect`), `shadow-menu` y `.scroll-filtros` (barra de 6 px con el tono del rol).
- **Posición:** `absolute z-50` bajo el campo (el padre debe ser `relative`), `max-h-64`, ancho del campo. **Sin portal, sin *flip* y sin ARIA.**
- **Barra de desplazamiento:** el panel va dentro del `<main class="tf-scroll">` y no en un portal como `MenuAnclado`. `scrollbar-color` se hereda de `.tf-scroll` y, si no es `auto`, Chrome ignora las reglas `::-webkit-scrollbar` de `.scroll-filtros` y deja la barra clásica de 15 px. Por eso `index.css` restablece `scrollbar-width: auto; scrollbar-color: auto` en `.scroll-filtros` (`scrollbar-width` no se hereda, se restablece igual; la regla de Firefox, más abajo, sigue ganando). Con eso la barra mide 6 px. En los usos de `ListaOpciones` (portal a `<body>` y hoja móvil, que va en `Modal`) la regla no cambia nada: medido.
- **Fuera de este panel, para otra decisión:**
  - **Portal con *flip* y ARIA** (combobox completo, como `FiltroSelect`): hoy el panel siempre abre hacia abajo, y los de Nueva RFQ a 1280 px y con el teclado abierto en móvil terminan por debajo del viewport.
  - **Paneles de proveedor** (`ConsolidarCompras.jsx` y el modal de vinculación de `DashboardPedidos.jsx`): conservan su propio panel (`surface-flotante` a mano).
  - **Dos comportamientos fijados por las pruebas, no arreglados:** el panel de producto muestra «Sin resultados. Se guardará como texto libre.» y «Agregar al catálogo» desde 1 carácter, antes del mínimo de búsqueda (3); y un error al buscar producto no muestra mensaje: se trata como «sin resultados» (marca y cliente sí muestran su error).

## Pestañas pegadas y carrusel (`FiltroPestanas` con `sticky`)

- **Alto y ancho:** ancho completo (`-mx-[var(--tf-pad-x)]` + `px-[var(--tf-pad-x)]`; por eso solo vale dentro de `main`) y 40 px de alto en reposo y pegada (pestañas `h-8` + `py-1`): sin salto de layout. Sin `sticky` la tira conserva su pastilla `bg-slate-100`, su degradado de 24 px y no lleva flechas (p. ej. Prórrogas).
- **Reposo:** las pestañas van dentro de una tarjeta (`data-tarjeta`): `surface` (token `--color-surface` + `--shadow-reposo` del rol, sin borde) con esquinas `rounded-xl` (12 px), alineada con el ancho del contenido.
- **Pegada:** la tarjeta se desvanece y entra una franja (`data-franja`) de ancho completo, `bg-surface` opaca (blanca), esquinas rectas, sin sombra ni borde, a ras del borde inferior de la barra superior móvil (0 px medidos en la app).
- **Transición entre reposo y pegada:** dos capas detrás de las pestañas, tarjeta y franja, que se cruzan. Cada una anima solo `opacity` y `transform` (`translateY(-6px)` ↔ 0): hacia «pegada» con `--anim-abrir` / `--ease-abrir`, de vuelta con `--anim-cerrar` / `--ease-cerrar`; con `prefers-reduced-motion` no hay desplazamiento (solo opacidad). El contenedor sticky y la tira no pintan nada: el alto no cambia y no hay salto.
- **Pestañas:** inactivas en texto plano con su punto de color; activa con la píldora oscura del rol; ambas `h-8` con esquinas de 12 px y `text-xs`. La tira lleva `px-1`, así que las pestañas quedan 4 px dentro del borde del contenido.
- **Carrusel (solo con desbordamiento):**
  - difuminado de 36 px por máscara hacia el color de las capas (blanco): a la derecha al inicio, a la izquierda solo tras desplazar, y desaparece en cada extremo; sin desbordamiento no hay difuminado.
  - la última pestaña asoma cortada a medias: `recortePestanas.js` calcula, al inicio del recorrido y al redimensionar, cuánto acortar el ancho visible (`style.width: calc(100% - Npx)`) cuando el corte cae casi en un borde de pestaña (borde exacto, astilla < 25 % o pestaña > 75 % visible). Si el corte ya cae a mitad de una pestaña no se toca.
  - una flecha circular (`size-6`, `bg-surface`, `shadow-boton`, chevron) por lado, solo cuando hay más contenido en ese lado; `aria-hidden` y `tabIndex -1` (las pestañas ya son accesibles con teclado). Desplaza ~70 % del ancho visible, suave (`behavior: 'smooth'`) o instantáneo con `prefers-reduced-motion`.
- **A ras del header:** `sticky` se pega al borde del *relleno* de `main` (14 px en móvil, 32 px en escritorio), no al del contenedor. El componente mide `padding-top` de `main` (y lo vuelve a medir al redimensionar) y lo resta de `top`.
- **Detección:** `IntersectionObserver` sobre un centinela de altura 0 y sin margen (`m-0`, no altera el `space-y` del padre) justo antes de la barra; raíz `main`, `rootMargin` = relleno superior. Sin `IntersectionObserver` no hay estado «pegada». `data-pegada` solo cambia las capas, nunca el layout.
- Los ids (`prefijoId`), el `scrollIntoView` de la pestaña activa y el desplazamiento horizontal no cambian.

## Carrusel horizontal (`useCarrusel`, `FlechaCarrusel`, `FiltroSegmentado carrusel`)

La lógica del carrusel de `FiltroPestanas` se extrajo a `useCarrusel.js` y la flecha a `FlechaCarrusel.jsx`, para compartirlas sin duplicar. `FiltroPestanas` (Logística, Solicitudes, Prórrogas) no cambia de aspecto ni de comportamiento (se comprobó el HTML y los estilos calculados antes y después, a 393 px).
- **`useCarrusel({ recortar, fade, cantidad, selectorItems, valorActivo, enVista })`** devuelve `{ ref, bordes, estilo, desplazar, medir }` y no pinta nada: mide el desbordamiento (`bordes.izq/der`, tolerancia de 2 px, al desplazar y al redimensionar), arma la máscara de difuminado de `fade` px y, con `recortar`, el ancho acortado (`recortePestanas`) para que la última opción asome cortada a medias; `desplazar(±1)` mueve ~70 % del ancho visible (instantáneo con movimiento reducido). Con `enVista` y `valorActivo`, centra la opción activa con `scrollIntoView({ inline: 'center' })` al montar y al cambiar; las vistas que ya lo hacen por su cuenta (Logística, Solicitudes, Prórrogas) no lo activan.
- **`FlechaCarrusel`** (`size-6`, `rounded-full`, `bg-surface`, `shadow-boton`, `aria-hidden`, `tabIndex -1`) se coloca con la prop `posicion` (clases completas escritas por quien la usa).
- **`FiltroPestanas`:** `recortar` y `flechas` valen por defecto lo mismo que `sticky`, pero son independientes: con `flechas` sin `sticky` las flechas van dentro de la tira (`left-1.5` / `right-1.5`).
- **`FiltroSegmentado carrusel`** (solo en la barra; excluyente con `colapsable`, que se ignora): la pista gris (`slate-100`, `rounded-xl`, `h-11` = 44 px en cualquier ancho: es una variante táctil) lleva un scroller con las opciones en texto plano y la activa como píldora oscura del rol (las mismas clases que el segmentado normal), difuminado de 24 px, última opción cortada a medias, flechas dentro de la pista (`left-1.5` / `right-1.5`), sin barra de desplazamiento (`scrollbar-width: none`, que Chrome respeta también en modo dispositivo) y la opción activa centrada al montar y al elegirla. `prefijo` no se muestra.

## Calendario de rango (`CalendarioRango`, `elegirDiaRango`)

Calendario mensual para elegir un día o un rango, controlado y presentacional (no guarda estado ni cierra nada). Reproduce el calendario que DashboardVendedor, DashboardCompras, DashboardPedidos y GestionOC repiten a mano dentro de `FiltroFechasContenedor`; esas cuatro pantallas **todavía no lo usan** y siguen con su copia (`DashboardVendedor` :313-358, `DashboardCompras`, `DashboardPedidos` en "Fecha confirmado" y `GestionOC`; la de `DashboardCompras` usa `rounded-xl` en las flechas de mes, de ahí `flechasRedondeo`). **Plan de migración:** una pantalla por commit, comparando el HTML y los estilos calculados antes y después a 393 px (como se hizo con `FiltroPestanas`), y con ello heredan teclado, foco visible y movimiento reducido (hoy sus copias no los tienen). Lo usa el modal de Rango.
- **Props:** `inicio`, `fin` (Date a las 00:00 o null), `mes` (Date del mes mostrado), `onCambiarMes(±1)`, `onElegirDia(Date)`, `max` (Date, último día elegible; sin `max` no hay límite) y `flechasRedondeo` (`'lg'` por defecto o `'xl'`).
- **Aspecto:** cabecera con el mes en mayúsculas y flechas `<` `>` (`p-1.5`, `rounded-lg`), iniciales `D L M M J V S` (9 px), días en filas de siete con `gap-1` y 11 px. Inicio y fin: `bg-slate-900` con texto blanco y círculo; días del medio: `bg-slate-100` sin radio. Medido en la hoja (393 px): contenedor de 288 px de ancho útil, cuadrícula de 5 filas = 138,5 px, día de 37,7×24,5.
- **`elegirDiaRango(inicio, fin, dia)`** → `{ inicio, fin, cerrar }`: sin inicio o con el rango completo, el toque empieza un rango nuevo (un solo toque = un día); con inicio y sin fin, un día anterior reemplaza el inicio y no cierra, y otro (también el mismo día) es el fin y cierra.
- **`max`:** los días posteriores llevan `aria-disabled` y no hacen nada al tocarlos; la flecha `>` se deshabilita en el mes de `max`.
- **Accesibilidad:** cada día lleva `aria-label` con la fecha completa ("3 de noviembre de 2026") más su papel ("inicio del rango", "fin del rango", "dentro del rango", "un día"), `aria-pressed` si está seleccionado y foco visible (contorno de 2 px del color primario con 2 px de separación); las flechas se llaman "Mes anterior" y "Mes siguiente"; el título del mes es `aria-live="polite"`; con movimiento reducido los días no animan (`motion-reduce:transition-none`).
- **Teclado** (roving tabindex: un solo día en el orden de tabulación, el que tuvo el foco, o el inicio, o hoy, o `max`, o el primero elegible del mes): izquierda/derecha ±1 día, arriba/abajo ±7, Inicio/Fin al primer/último día de su fila (domingo/sábado, sin salir del mes), AvPág/RePág al mismo día del mes siguiente/anterior (o al último día si no existe); al salir del mes se llama a `onCambiarMes(±1)` y el foco sigue al día. Enter y Espacio eligen con la activación nativa del botón (no se interceptan). **Nunca pasa de `max`:** un destino posterior se queda en `max` y uno en un mes posterior no se mueve; los días deshabilitados no están en la tabulación. Con Ctrl, Alt o Meta no se intercepta nada.
- **`autoFoco`:** al montar lleva el foco al día de la selección o a hoy (un cuadro después, para quedar sobre el foco que el modal da a su panel). En `ModalRango` está activo: al abrir, el foco queda en el día; al cerrar, `Modal` devuelve el foco a quien lo abrió (el botón "Rango" del selector o la etiqueta de fechas).
- Usa `obtenerDiasDelMes` de `views/vendedor/dashboard/utils/dashboardVendedorHelpers.js` (dependencia de `components` hacia `views`; pendiente moverla a `utils` cuando se migren las pantallas).

### `EtiquetaFechasRango` (`views/analisis/components/EtiquetaFechasRango.jsx`)
Las fechas del período Rango como botón: `<EtiquetaFechasRango desde hasta onEditar className />`. Pinta una `Etiqueta` (`tono="apagado"`, `tamano="compacta"`, icono de calendario) con "01/11 – 15/11", "Desde 01/11" o "Hasta 05/11" (`textoRangoCorto` de `opcionesPeriodo.js`). Lleva `data-linea-fechas` y `aria-label="Editar fechas del rango"`; su área de toque llega a 44 px con un pseudo-elemento (24 px de etiqueta + 4 arriba + 16 abajo), sin agrandarla a la vista, y tiene foco visible. Solo se pinta con período Rango (lo decide quien la usa); `className` la coloca. La usan el layout móvil y el de escritorio de Análisis.

### `ModalRango` (Rango de fechas, en móvil y en escritorio)
Modal para elegir un día o un rango desde el selector de período de Análisis; el mismo en móvil y en escritorio (ya no depende de `isMobile`: la variante `hoja` es una hoja inferior en móvil y una tarjeta centrada de 384 px desde `sm`). Es un `<Modal variante="hoja" ancho="sm" como="form">` con el tono `rol` (el botón Aplicar sigue el color del rol), con `useCapaAtras` para el botón atrás. Cuerpo: un resumen de solo lectura y el `CalendarioRango`; sin campos nativos.
- **Resumen** (`data-resumen-rango`, `aria-live`): "dd/mm/aaaa — dd/mm/aaaa" con un rango; "dd/mm/aaaa (un día)" con un solo día (un toque, o el mismo día como inicio y fin), con una ayuda debajo ("Se aplicará solo este día. Toca otro día para elegir un rango."); "Elige un día o un rango" sin selección.
- **Aplicar:** deshabilitado sin inicio; con solo el inicio aplica desde = hasta; `validarRangoFechas` queda como red de seguridad. No cambia nada hasta Aplicar: Cancelar, la X, el fondo, Escape y el botón atrás cierran sin aplicar.
- **Prellenado:** abre con las fechas de estado de la vista (las actuales si Rango está activo, o las últimas guardadas). `max` = hoy: no hay días futuros.
- **Cableado** (`AnalisisEstadisticas.jsx`): elegir "Rango" abre el modal y no cambia `periodo` hasta Aplicar (`setFechaInicio`, `setFechaFin`, `setPeriodo('custom')`, `setPageVendedores(1)`); las fechas del Rango van como `EtiquetaFechasRango` ("01/11 – 15/11", "Desde 01/11" o "Hasta 05/11"; `Etiqueta` tono `apagado`, `compacta`, icono de calendario; es un botón "Editar fechas del rango" con área de toque de 44 px que reabre el modal con las fechas): en móvil bajo el carrusel, alineada a su borde izquierdo (`mt-1`, 28 px); en escritorio justo debajo del segmentado del período, alineada a la derecha, sin que la cabecera crezca. "Filtros (N)" no cuenta las fechas; Limpiar sí. Claves de sesión sin cambios (`analisis_filtro_periodo`).
- **Pendiente:** Aplicar exige al menos el inicio: los rangos abiertos (solo "desde" o solo "hasta") y teclear las fechas ya no se pueden hacer en Análisis (ni en móvil ni en escritorio); los que ya estaban guardados en la sesión se leen igual.

## Estados de un campo (`estilosCampo.js`)
| Estado | Fondo | Borde | Texto / icono |
| --- | --- | --- | --- |
| Reposo | `surface-muted` | `border` | `slate-700` / `slate-400` |
| Hover | `surface` (blanco) | `border` | igual |
| Foco visible (teclado) | el del estado | anillo `primary/50` de 2 px | igual |
| Abierto | `--color-filtro-abierto` (6 % de `primary`, igual que su menú), sin el radio del lado del menú | transparente, sin anillo | igual |
| Seleccionado (valor ≠ "Todos") | `--color-filtro-activo` | transparente | valor `--color-filtro-texto`, icono `primary` |

Se aplica a select, fecha con rango, búsqueda con texto, conmutador activo y segmentado con `valorNeutro` distinto; en la hoja tiñe la fila entera. Tokens (tokens.css, siguen al rol): `--color-filtro-abierto` = 6 % de `primary` sobre `surface` (campo abierto y menú, una sola pieza; evita el blanco sobre blanco); `--color-filtro-activo` = 16 % de `primary` sobre `surface`; `--color-filtro-texto` = `primary-strong` mezclado con negro al 20 % (≥ 4,5:1 sobre `--color-filtro-activo` en los 4 roles y sin rol; con `primary-strong` a secas, sin rol daba 3,2:1).

## Animación (una sola fuente: tokens.css)
| Token | Valor | Se usa en |
| --- | --- | --- |
| `--anim-abrir` / `--ease-abrir` | 220 ms, `cubic-bezier(.2,.8,.2,1)` | desplegable y acordeón al abrir |
| `--anim-cerrar` / `--ease-cerrar` | 140 ms, `cubic-bezier(.4,0,1,1)` | desplegable y acordeón al cerrar |
| `--anim-hoja-abrir` | 280 ms (con `--ease-abrir`) | hoja inferior al abrir |
| `--anim-hoja-cerrar` | 200 ms (con `--ease-cerrar`) | hoja inferior al cerrar |

Solo `clip-path`, `transform` y `opacity` (el acordeón anima además `grid-template-rows`). Desplegable: `clip-path` de `inset(0 -24px 100% -24px)` a `inset(0 -24px -48px -24px)` + 5 px de desplazamiento + opacidad. Con `prefers-reduced-motion` todo se reduce a un fundido de ~120 ms (el acordeón sin transición). El desplegable sigue montado durante la salida.

## Calendario emergente (`FiltroFechaCampo` + `FiltroFechasContenedor`)
La vista conserva su estado `abierto`, su `relative`/`ref` de "clic fuera" y la lógica de rango; pasa como hijo solo la cabecera de mes y la cuadrícula de días. `FiltroFechaCampo` es el disparador.
- Dentro de la hoja móvil: acordeón en línea (clase `.filtro-acordeon`), una fila más del acordeón; cerrado queda `inert`.
- ≥ md: desplegable absoluto `right-0 mt-2 z-30`.
- < md fuera de la hoja: hoja inferior propia en un portal a `<body>` (`z-[80]`) sobre el dock (`bottom: var(--bottom-dock-h)`). Motivo: `<main>` usa `@container` (contexto de apilamiento) y un `z-40` dentro de `main` nunca supera al `BottomDock`.

## Fechas en modo nativo (`FiltroFechas`)
Dos `<input type="date">` con el estilo de campo para pantallas sin calendario propio. Hoy solo lo usa `ProrrogasPage` en línea (Análisis ya no: elige el Rango con `ModalRango`). `value` y `onChange` usan `{ desde, hasta }` en ISO (AAAA-MM-DD), el mismo formato que guardan las vistas; el componente no guarda estado.
- Escritorio: accesos rápidos + un solo campo compuesto ("01/11/2026 → 30/11/2026"), `data-peso="3"` en la rejilla.
- Hoja móvil: fila "Fecha" (acordeón, una fila abierta a la vez, atrás por capas) con los accesos y los dos campos en línea.
- Accesos "Mes actual", "Todas las fechas" y "Personalizado": `FiltroSegmentado` cuyo valor se DERIVA del rango (`derivarAcceso`: igual al mes actual, vacío u otro); "Personalizado" solo enfoca el campo desde.
- Estado seleccionado cuando el rango se aparta de `porDefecto` (por defecto el mes actual). El modo calendario (`FiltroFechaCampo` + `FiltroFechasContenedor`) no cambia.

## Ejemplo
```jsx
<BarraFiltros
  busqueda={<FiltroBusqueda value={q} onChange={(t) => { setQ(t); setPagina(1); }} ariaLabel="Buscar por referencia o cliente" />}
  filtros={<>
    <FiltroSelect value={estado} onChange={setEstado} opciones={ESTADOS} prefijo="Estado:" ariaLabel="Filtrar por estado" />
    {esGerente && <FiltroSelect value={vendedor} onChange={setVendedor} opciones={vendedores} prefijo="Vendedor:" />}
  </>}
  limpiar={<BotonLimpiar activos={n} onClick={limpiarTodo} />}
  extremo={<ContadorResultados total={total} unidad="solicitudes" />}
  filtrosActivos={n}
  resultados={total}
/>
```

## Reglas
- **Cantidades con singular y plural:** cada pantalla migrada pasa `singular` y `plural` a `ContadorResultados`, y cualquier texto con una cantidad usa `pluralizar(n, singular, plural)` (`utils/pluralizar.js`): "1 solicitud", "0 solicitudes". Nunca "1 solicitudes".
- Sin etiqueta visible encima en escritorio: cada control lleva `aria-label` y, si hace falta, un prefijo interno ("Estado: Todos", apilado si el valor es largo). En la hoja móvil las etiquetas son visibles.
- Controles de la barra: borde suave y sin sombra; `BotonLimpiar` y `BotonExportar` son `Button secondary` (sombra de botón, sin borde).
- Alturas: 44 px en móvil y en las filas de la hoja, 36 px en la barra desde `md`.
- Solo tokens y clases de paleta ya usadas (`slate`); `check:colores` y `check:superficies` deben seguir en verde.

## Pantallas migradas (F1–F3)
| Pantalla | Claves | Controles |
| --- | --- | --- |
| `DashboardVendedor` (vendedor, gerente y administrador; comprador no la ve) | `dv_*` | búsqueda, Resultado, Estado, Vendedor (no vendedor), Prórroga (solo gerente), fecha |
| `DashboardCompras` (Bandeja RFQ; `readOnly` para gerente y administrador) | `dc_*` | búsqueda, Resultado, Estado, Vendedor (siempre), fecha |
| `DashboardPedidos` | `dp_*` | búsqueda ítem/ref/cliente, Proveedor (comprador y administrador), Estado logístico, búsqueda N° OC, fecha confirmado; la selección de filas y "Vincular selección" quedan fuera |
| `GestionOC` (lista) | `goc_*` | búsqueda, Proveedor, Estado logístico, fecha de creación; el detalle de la OC no tiene filtros (solo entradas de datos: tracking, retaceo) |
| `ProrrogasPage` | — (sin persistencia) | búsqueda, `FiltroFechas` (mes actual por defecto), Vendedor (Todos/Propias/Otros, solo gerencia) y contador; las pestañas (`FiltroPestanas`, ids `tab-prorroga-*`) siguen dentro del panel de la tabla. "Limpiar" restablece mes actual, todos los vendedores y sin búsqueda; el contador cuenta lo que se aparta de ese estado (las pestañas no cuentan) |
| `RetaceosView` | — (sin persistencia) | Mes y Proveedor; la fecha de la fila en edición es entrada de datos |

## Qué no se homologa
Los calendarios propios de los cuatro dashboards (ver «Calendario de rango»), la selección de filas de `DashboardPedidos`, las claves de persistencia y la lógica de filtrado de cada vista, y las condiciones por rol (las decide la vista).

## Análisis y Estadísticas (F5)

- Período (7D … Histórico): `FiltroSegmentado` en las acciones de la cabecera (`OPCIONES_PERIODO`); sin cambio de estado ni de claves `analisis_*`.
- Barra única (`busquedaEnBarraMovil`): búsqueda de cliente, año del histórico (solo con "Histórico"), rango (solo con "Rango"), vendedor (no para el rol vendedor), resultado, seguimiento, `acciones` = Exportar y contador "N solicitud(es)".
- Año del histórico: `FiltroSelect sinTodos` (siempre hay un valor: un año o "Todo el historial"; sin estado "seleccionado").
- Rango: `ModalRango` (ver arriba), sin campos en la barra; la alerta de incoherencia de fechas del `encabezado` solo protege datos viejos de sesión alterados, y el aviso de histórico lento también va en `encabezado`.
- Vendedor: el número de vendedores se conserva en la opción neutra: "Todos (N)".
- `acciones` de `BarraFiltros`: en escritorio entran en el bloque final (ancho reservado 440 px); en móvil son la última fila de la hoja (`BotonExportar` modo hoja). **Sin filtros dentro de la hoja** (Solicitudes y Logística de Análisis): el botón "Filtros" no se pinta (`hayFiltrosHoja` ya no cuenta `acciones`) y, con `busquedaEnBarraMovil`, `acciones` va en la barra junto al buscador como botón de icono de 44 px (`BotonExportar` modo `icono`, `aria-label` = etiqueta). Si la búsqueda va dentro de la hoja, el botón "Filtros" se mantiene. Con `filas` (escritorio), `acciones` también entra en el bloque final de la última fila, entre `limpiar` y `extremo`, y el bloque reserva 440 px (288 sin `acciones`).

## Checklist al migrar una pantalla (`filtrosActivos` y Limpiar)
- `filtrosActivos` = lo que hay **dentro de la hoja** (no cuenta la búsqueda si va en la barra, ni las fechas del Rango, ni las pestañas). Si el orden o un segmentado se aparta de su valor inicial y está en la hoja, cuenta.
- `BotonLimpiar activos` = **todo** lo que Limpiar restablece (búsqueda incluida) y Limpiar debe restablecerlo todo, también la página a 1. Lo que no aparece en la barra y sigue filtrando es un **filtro invisible**: se evita o se anota en pendientes.
- Los chips de contexto (`ChipsFiltroContexto`) no cuentan ni los limpia Limpiar: tienen su propia X.
- `singular` y `plural` en `ContadorResultados`; `aria-label` en cada control; solo tokens; `check:colores` y `check:superficies` en verde.

## Búsqueda en la barra en móvil (patrón de los dashboards)
`DashboardVendedor`, `DashboardCompras`, `DashboardPedidos` y `GestionOC` usan `busquedaEnBarraMovil`: en móvil la tarjeta lleva el buscador, "Filtros (N)" y Limpiar (icono de 44 px) en una fila, y la hoja contiene solo los filtros. La tarjeta mide 92 px a 393 px (antes 72) con y sin filtros activos. Ninguna perdió filtros en la hoja. `RetaceosView` no tiene búsqueda y no se tocó (además `ENABLE_RETACEOS` está en `false`).

## Pantallas de Análisis (F4–F7)
- **F4 Prórrogas:** ver la tabla de F1–F3; `filas` + `busquedaAparte`, `FiltroFechas` en línea.
- **F5 Análisis y Estadísticas:** ver la sección siguiente; el período es un carrusel en móvil y el Rango abre `ModalRango` en móvil y en escritorio.
- **F6 Análisis de clientes, vendedores y logística:** `BarraFiltros` con búsqueda, orden (`FiltroSegmentado colapsable`, "Filtros (N)" cuenta el orden distinto del inicial y Limpiar lo devuelve a `total`), Limpiar, Exportar y contador; en logística además `FiltroPestanas` (`tab-log-*`) fuera de la hoja. Productos conserva su filtro `analisis_resultado_filter` sin chip (filtro invisible, pendiente). Pendiente F6b: chip de vendedor en Clientes y de cliente en Vendedores.
- **F7 Historiales (cliente, vendedor y producto):** `BarraFiltrosHistorial` (`views/analisis/components/`), solo presentación: recibe valores, `onChange`, opciones y conteos y cada Historial conserva su estado, sus claves de sesión y sus cálculos. Escritorio en dos filas (búsqueda, Cliente y Estado; Modalidad y seguimiento, con Limpiar, Exportar y contador). Móvil: búsqueda en la barra y el resto en la hoja. `soloAnulados` oculta Estado y seguimiento. Modalidad es siempre un desplegable (`FiltroSelect`, "Todas" más las modalidades presentes en la vista), con cualquier número de modalidades, en escritorio y móvil y en la vista normal y la de seguimiento; si la modalidad guardada en sesión ya no está en la vista se muestra y se aplica como "Todas" sin borrar el valor guardado. **Aviso:** en el Historial de vendedor las opciones de Cliente salen de los movimientos ya filtrados por búsqueda, Estado y Modalidad; si esos filtros dejan un solo cliente (`opcionesCliente.length ≤ 1`) el select se oculta, y si ya había un cliente elegido el filtro sigue aplicándose sin verse ni contarse en "Filtros (N)" (solo lo quita Limpiar o cambiar los otros filtros).
- **`ChipsFiltroContexto`** (`views/analisis/components/`): chips compactos (28 px, `surface`, o `surface-plana` con `plana` dentro de otra superficie) con el contexto del que se llega (vendedor, cliente) y una X de 24 px con área de toque de 32 px; en móvil comparten una fila y se truncan. Van en el slot `encabezado` de la barra.
