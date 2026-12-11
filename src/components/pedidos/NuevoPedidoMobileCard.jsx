import React, { useEffect } from 'react';
import { X, Loader2 } from 'lucide-react';
import { PanelSugerencias } from '../filtros/PanelSugerencias';

export const NuevoPedidoMobileCard = ({
  idx, p, productosLen, removeFila, updateProducto,
  intentoGuardar, errores,
  // Producto Autocomplete
  sugerenciasProducto, buscandoProducto, mostrarSugerenciasProducto, indiceSugerenciaProducto,
  setMostrarSugerenciasProducto, setIndiceSugerenciaProducto,
  updateMarcaState, buscarProductosConDebounce, manejarTeclasProducto, seleccionarSugerenciaProducto,
  setModalNuevoProd,
  // Marca Autocomplete
  sugerenciasMarca, buscandoMarca, mostrarSugerenciasMarca, indiceSugerenciaMarca,
  setMostrarSugerenciasMarca, setIndiceSugerenciaMarca,
  buscarMarcasConDebounce, manejarTeclasMarca, seleccionarSugerenciaMarca, errorMarca
}) => {
  // Ir al inicio al montar el primer ítem (cuando carga la vista)
  useEffect(() => {
    if (idx === 0) (document.querySelector('main') || window).scrollTo({ top: 0, behavior: 'instant' });
  }, [idx]);

  return (
    <div className="bg-slate-50/80 rounded-2xl p-4 border border-slate-200/80 space-y-3 relative">
      <div className="flex items-center justify-between pb-2 border-b border-slate-200/60">
        <span className="text-xs font-black text-slate-700 uppercase tracking-wider">
          Ítem #{idx + 1}
        </span>
        {productosLen > 1 && (
          <button 
            type="button"
            onClick={() => removeFila(idx)}
            className="w-8 h-8 rounded-xl flex items-center justify-center text-rose-500 hover:bg-rose-50 transition-all font-bold"
            aria-label="Eliminar ítem"
          >
            <X size={16} />
          </button>
        )}
      </div>

      <div>
        <label className="block text-[9px] font-black text-slate-400 uppercase mb-1 tracking-widest">
          Descripción del Repuesto
        </label>
        <div className="relative">
          <input 
            type="text" 
            required
            className={`w-full p-3 rounded-xl outline-none font-bold uppercase text-base transition-all shadow-xs ${intentoGuardar && errores?.desc ? 'border border-rose-500 bg-rose-50 text-rose-700 placeholder-rose-300' : 'bg-white border border-slate-200 text-slate-700 focus:border-primary'}`}
            placeholder="SKU o nombre del ítem..."
            value={p.desc}
            onFocus={() => {
              updateMarcaState(setMostrarSugerenciasProducto, idx, true);
              if ((sugerenciasProducto || []).length > 0 && indiceSugerenciaProducto < 0) {
                updateMarcaState(setIndiceSugerenciaProducto, idx, 0);
              }
            }}
            onBlur={() =>
              setTimeout(() => {
                updateMarcaState(setMostrarSugerenciasProducto, idx, false);
                updateMarcaState(setIndiceSugerenciaProducto, idx, -1);
              }, 200)
            }
            onKeyDown={(e) => manejarTeclasProducto(e, idx)}
            onChange={(e) => {
              updateProducto(idx, 'desc', e.target.value.toUpperCase());
              updateMarcaState(setMostrarSugerenciasProducto, idx, true);
              buscarProductosConDebounce(idx, e.target.value);
            }}
          />
          {buscandoProducto && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2">
              <Loader2 size={16} className="animate-spin text-slate-400" />
            </div>
          )}

          {mostrarSugerenciasProducto && String(p.desc || '').trim().length >= 1 && (
            <PanelSugerencias
              variante="producto"
              sugerencias={sugerenciasProducto || []}
              cargando={Boolean(buscandoProducto)}
              activo={indiceSugerenciaProducto}
              textoCargando="Buscando en catálogo..."
              textoVacio="Sin resultados. Se guardará como texto libre."
              textoAgregar={`Agregar "${p.desc}" al catálogo`}
              onActivar={(sIdx) => updateMarcaState(setIndiceSugerenciaProducto, idx, sIdx)}
              onElegir={(s) => seleccionarSugerenciaProducto(idx, s)}
              onAgregar={() => {
                setModalNuevoProd({ isOpen: true, idx, sku: p.desc || '', producto: '', marca: p.marca || '', saving: false });
                updateMarcaState(setMostrarSugerenciasProducto, idx, false);
              }}
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 mt-3">
        <div className="col-span-2">
          <label className="block text-[9px] font-black text-slate-400 uppercase mb-1 tracking-widest">
            Marca / Referencia
          </label>
          <div className="relative">
            <input 
              type="text" 
              className="w-full p-3 bg-white border border-slate-200 rounded-xl outline-none font-bold text-primary-strong text-base italic focus:border-primary transition-all shadow-xs"
              placeholder="Marca..."
              value={p.marca}
              onFocus={() => {
                updateMarcaState(setMostrarSugerenciasMarca, idx, true);
                if ((sugerenciasMarca || []).length > 0 && indiceSugerenciaMarca < 0) {
                  updateMarcaState(setIndiceSugerenciaMarca, idx, 0);
                }
              }}
              onBlur={() =>
                setTimeout(() => {
                  updateMarcaState(setMostrarSugerenciasMarca, idx, false);
                  updateMarcaState(setIndiceSugerenciaMarca, idx, -1);
                }, 120)
              }
              onKeyDown={(e) => manejarTeclasMarca(e, idx)}
              onChange={(e) => {
                const marcaEnMayusculas = e.target.value.toUpperCase();
                updateProducto(idx, 'marca', marcaEnMayusculas);
                updateMarcaState(setMostrarSugerenciasMarca, idx, true);
                buscarMarcasConDebounce(idx, marcaEnMayusculas);
              }}
            />

            {mostrarSugerenciasMarca && String(p.marca || '').trim().length >= 2 && (
              <PanelSugerencias
                variante="linea"
                sugerencias={sugerenciasMarca || []}
                cargando={Boolean(buscandoMarca)}
                error={errorMarca}
                activo={indiceSugerenciaMarca}
                textoCargando="Buscando marcas guardadas..."
                textoVacio="No hay coincidencias. Se guardará como nueva al enviar."
                onActivar={(sIdx) => updateMarcaState(setIndiceSugerenciaMarca, idx, sIdx)}
                onElegir={(s) => seleccionarSugerenciaMarca(idx, s.nombre || '')}
              />
            )}
          </div>
        </div>

        <div>
          <label className="block text-[9px] font-black text-slate-400 uppercase mb-1 tracking-widest">
            Cant.
          </label>
          <input 
            type="number" 
            min="1"
            className={`w-full p-3 rounded-xl text-center font-black text-base outline-none transition-all shadow-xs ${intentoGuardar && errores?.cant ? 'border border-rose-500 bg-rose-50 text-rose-700' : 'bg-white border border-slate-200 text-slate-700 focus:border-primary'}`}
            value={p.cant}
            onChange={(e) => updateProducto(idx, 'cant', parseInt(e.target.value) || 1)}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mt-3 border-t border-slate-100 pt-3">
        <div>
          <label className="block text-[9px] font-black text-slate-400 uppercase mb-1 tracking-widest">
            Precio Venta (OC)
          </label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">$</span>
            <input 
              type="number" 
              min="0" step="0.01"
              className={`w-full p-3 pl-7 rounded-xl font-black text-base outline-none transition-all shadow-xs ${intentoGuardar && errores?.precio ? 'border border-rose-500 bg-rose-50 text-rose-700 placeholder-rose-300' : 'bg-white border border-slate-200 text-slate-800 focus:border-primary'}`}
              value={p.precio || ''}
              onChange={(e) => {
                let val = parseFloat(e.target.value);
                if (val < 0) val = Math.abs(val);
                updateProducto(idx, 'precio', isNaN(val) ? '' : val);
              }}
              placeholder="0.00"
            />
          </div>
        </div>
        <div>
          <label className="block text-[9px] font-black text-slate-400 uppercase mb-1 tracking-widest">
            Tiempo Entrega
          </label>
          <input 
            type="number" min="0" step="1"
            className={`w-full p-3 rounded-xl font-bold text-base outline-none transition-all shadow-xs ${intentoGuardar && errores?.tiempoEntrega ? 'border border-rose-500 bg-rose-50 text-rose-700 placeholder-rose-300' : 'bg-white border border-slate-200 text-slate-700 focus:border-primary'}`}
            value={p.tiempoEntrega || ''}
            onChange={(e) => {
              const val = e.target.value.replace(/\D/g, '');
              updateProducto(idx, 'tiempoEntrega', val);
            }}
            placeholder="Ej: 10"
          />
        </div>
      </div>

      <div className="mt-3 border-t border-slate-100 pt-3">
        <label className="block text-[9px] font-black text-slate-400 uppercase mb-1 tracking-widest">
          Modalidad
        </label>
        <select
          value={p.modalidad || 'Aéreo'}
          onChange={(e) => updateProducto(idx, 'modalidad', e.target.value)}
          className="w-full p-3 bg-white border border-slate-200 rounded-xl font-black text-slate-700 text-sm outline-none focus:border-primary transition-all shadow-xs"
        >
          <option value="Aéreo">Aéreo</option>
          <option value="Marítimo">Marítimo</option>
        </select>
      </div>
    </div>
  );
};
