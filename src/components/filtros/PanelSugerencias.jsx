import React from 'react';
import { Loader2, PlusCircle } from 'lucide-react';
import { Etiqueta } from '../Etiqueta';

/**
 * Panel de sugerencias de los campos de autocompletar (producto y marca de Nueva RFQ y Nuevo Pedido). SOLO PINTA: la búsqueda, el
 * debounce, el teclado, el cierre al perder el foco, el valor libre y "Agregar al catálogo" viven en la vista, que decide cuándo
 * mostrarlo y pasa los manejadores. Mismo estilo que el desplegable de FiltroSelect: fondo `bg-filtro-abierto`, `shadow-menu`,
 * barra `.scroll-filtros`, fila resaltada de borde a borde (sin radio ni margen) con `bg-slate-100`.
 *
 * Posicionamiento: `absolute z-50` bajo el campo; el padre debe ser `relative`. Sin portal ni flip (ver docs/filtros.md).
 *
 * `variante`: 'producto' (fila de 2 o 3 líneas: SKU, nombre, "marca — categoría", insignia "local") o 'linea' (una sola línea de texto: marca y cliente).
 * Estados (mismo estilo): `cargando`, vacío (`textoVacio`), `error` (texto) y, solo si llega `onAgregar`, la acción "Agregar al catálogo"
 * debajo del vacío. Las opciones son <button> y eligen con onMouseDown (el campo aún tiene el foco: así su onBlur no las cierra antes).
 *   sugerencias: producto { id, s (SKU), n (nombre), m (marca), c (categoría), local } · línea (marca, cliente) { id, nombre }
 */
const FILA = 'block w-full text-left';
const ESTADO = 'flex items-center gap-2 px-3 py-2 text-xs';

export const PanelSugerencias = ({
  variante = 'producto',
  sugerencias = [],
  cargando = false,
  error = '',
  activo = -1,
  textoCargando,
  textoVacio,
  textoAgregar,
  onActivar,
  onElegir,
  onAgregar,
}) => {
  const lista = sugerencias || [];
  const vacio = !cargando && lista.length === 0;

  return (
    <div className="scroll-filtros absolute z-50 mt-1 max-h-64 w-full overflow-y-auto overscroll-contain rounded-lg bg-filtro-abierto py-1 shadow-menu">
      {cargando && (
        <div className={`${ESTADO} text-slate-500`}>
          <Loader2 size={14} aria-hidden="true" className="shrink-0 animate-spin" />
          <span>{textoCargando}</span>
        </div>
      )}

      {vacio && !error && <div className={`${ESTADO} text-slate-500`}>{textoVacio}</div>}

      {!cargando && error && <div className={`${ESTADO} text-danger`}>{error}</div>}

      {!cargando && lista.map((s, i) => {
        const resaltada = i === activo ? 'bg-slate-100' : '';
        if (variante === 'linea') {
          return (
            <button
              key={s.id}
              type="button"
              className={`${FILA} min-h-9 px-3 py-2 text-xs font-medium text-slate-700 ${resaltada}`}
              onMouseEnter={() => onActivar(i)}
              onMouseDown={() => onElegir(s)}
            >
              {s.nombre}
            </button>
          );
        }
        const detalle = [s.m, s.c].filter(Boolean).join(' — ');
        return (
          <button
            key={s.id}
            type="button"
            className={`${FILA} px-3 py-1.5 ${resaltada}`}
            onMouseEnter={() => onActivar(i)}
            onMouseDown={() => onElegir(s)}
          >
            <span className="flex items-center gap-2">
              <span className="text-sm font-semibold leading-5 text-slate-900">{s.s}</span>
              {s.local && <Etiqueta tono="apagado">local</Etiqueta>}
            </span>
            {s.n && <span className="line-clamp-2 break-words text-xs leading-4 text-slate-500">{s.n}</span>}
            {detalle && <span className="block text-[11px] leading-4 text-slate-400">{detalle}</span>}
          </button>
        );
      })}

      {vacio && onAgregar && (
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-filtro-texto hover:bg-slate-100"
          onMouseDown={onAgregar}
        >
          <PlusCircle size={14} aria-hidden="true" className="shrink-0" />
          {textoAgregar}
        </button>
      )}
    </div>
  );
};
