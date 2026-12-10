import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { pluralizar } from '../../utils/pluralizar';
import { useNavigate, Navigate } from 'react-router-dom';
import { ArrowLeft, Zap, Clock } from 'lucide-react';
import { extraerTodosLosMovimientos, exportarMovimientosExcel } from '../../utils/exportarExcel';
import { normalizarBusqueda } from '../../utils/normalizers';
import { Etiqueta } from '../../components/Etiqueta';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { BarraFiltros, BotonExportar, BotonLimpiar, ContadorResultados, FiltroBusqueda, FiltroSegmentado } from '../../components/filtros';
import { getRoleTheme, formatearTiempoRespuesta, formatearTiempoCierre } from './theme';
import {
  claveVendedor, describirConversionEntidad, montosDeSolicitud, nombreVendedor, resumirEntidades, TITULO_CONVERSION, TITULO_GANADAS
} from './utils/resumenEntidades';
import { formatearConversion } from './utils/resumenProductos';
import { DecisionSummaryMobile, DecisionSummaryColumns } from './components/DecisionSummary';
import { ChipsFiltroContexto } from './components/ChipsFiltroContexto';
import { acumularFaseSeguimiento, describirFasesSeguimiento, obtenerFaseSolicitudCacheada } from '../../utils/faseSeguimiento';
import { cumpleFiltroPeriodoAnalisis } from './utils/periodoAnalisis';
import { useSessionState } from '../../hooks/usePersistedState';
import {
  getHoyElSalvador,
  cargarFiltroPeriodoStorage
} from '../../utils/dateValidation';
import { TablePagination } from '../../components/ui/TablePagination';
import { TITULO_EN_SEGUIMIENTO } from './utils/textosSeguimiento';

/** Opciones de "Ordenar" (mismo orden y rótulos que antes). El peso reserva el ancho de la fila de botones en la barra. */
const OPCIONES_ORDEN_VENDEDORES = [
  { value: 'total', label: 'Más Solicitudes' },
  { value: 'pedidos', label: 'Más ganadas' },
  { value: 'efectividad', label: 'Conversión' },
  { value: 'monto', label: 'Mayor Monto' },
  { value: 'decisiones', label: 'Más ventas perdidas' }
];
const ANCHO_ORDEN_VENDEDORES = 5;
const ORDEN_INICIAL_VENDEDORES = 'total';

export const DetalleVendedoresAnalisis = ({ role, solicitudes = [], ordenesCompra = [] }) => {
  const navigate = useNavigate();
  const theme = useMemo(() => getRoleTheme(role), [role]);
  const [searchTerm, setSearchTerm] = useSessionState('analisis_vend_dir_search', '');
  // Filtro de cliente que llega desde el dashboard (clave compartida con Análisis, Productos, Solicitudes y los Historiales)
  const [clienteFilter, setClienteFilter] = useSessionState('analisis_cliente_search', '');
  const [criterioOrden, setCriterioOrden] = useSessionState('analisis_vend_dir_orden', 'total'); // 'total' | 'pedidos' | 'efectividad' | 'monto'
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Filtro de período sincronizado con el dashboard (guardado en sessionStorage)
  const filtroPeriodo = useMemo(() => cargarFiltroPeriodoStorage(), []);
  const rangoEsteMes = useMemo(() => {
    const hoy = getHoyElSalvador();
    const [yStr, mStr] = hoy.split('-');
    const y = parseInt(yStr, 10);
    const m = parseInt(mStr, 10);
    const sigY = m === 12 ? y + 1 : y;
    const sigM = m === 12 ? 1 : m + 1;
    return {
      inicio: new Date(`${yStr}-${mStr}-01T00:00:00-06:00`),
      fin: new Date(`${sigY}-${String(sigM).padStart(2, '0')}-01T00:00:00-06:00`)
    };
  }, []);

  useEffect(() => {
    document.querySelector('main')?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, []);

  // Scroll horizontal por arrastre (drag) para la tabla, además del swipe nativo táctil
  const scrollContainerRef = useRef(null);
  const isDraggingRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartScrollLeftRef = useRef(0);

  const handleDragStart = useCallback((e) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    isDraggingRef.current = true;
    dragStartXRef.current = e.pageX - el.offsetLeft;
    dragStartScrollLeftRef.current = el.scrollLeft;
  }, []);

  const handleDragEnd = useCallback(() => {
    isDraggingRef.current = false;
  }, []);

  const handleDragMove = useCallback((e) => {
    const el = scrollContainerRef.current;
    if (!isDraggingRef.current || !el) return;
    e.preventDefault();
    const x = e.pageX - el.offsetLeft;
    const walk = x - dragStartXRef.current;
    el.scrollLeft = dragStartScrollLeftRef.current - walk;
  }, []);

  const parseDate = (val) => {
    if (!val) return null;
    if (typeof val === 'object') {
      if (typeof val.toDate === 'function') {
        try { return val.toDate(); } catch { return null; }
      }
      if (typeof val.seconds === 'number') {
        return new Date(val.seconds * 1000);
      }
    }
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d;
  };

  const formatearDinero = (val) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(val || 0);
  };

  // Agrupar por vendedor
  const datosVendedores = useMemo(() => {
    const ahora = new Date();
    const filtradas = solicitudes.filter((s) => {
      // Filtro por fecha (respeta el período seleccionado en el dashboard)
      const fechaSol = parseDate(s.fechaS || s.fechaCreacion);
      if (!cumpleFiltroPeriodoAnalisis({ fecha: fechaSol, filtroPeriodo, rangoEsteMes, ahora })) return false;
      return !(clienteFilter && !normalizarBusqueda(s.cliente || '').includes(normalizarBusqueda(clienteFilter)));
    });
    // Las cifras de ítems y de solicitudes ganadas salen de `resumirEntidades` (la regla de los Historiales, F8d); el vendedor se agrupa por nombre
    // normalizado, como lo resuelve el Historial de Vendedor. Aquí solo se suman el seguimiento, los estados guardados, los montos y los tiempos.
    const resumenes = new Map(resumirEntidades(filtradas, claveVendedor).map((r) => [r.clave, r]));

    const map = {};
    filtradas.forEach((s) => {
      const nombre = nombreVendedor(s);
      const key = claveVendedor(s);
      const email = (s.vendedorEmail || '').trim();

      if (!map[key]) {
        // Un vendedor cuyas solicitudes no traen ítems sigue en la lista (con ceros y conversión "—").
        const r = resumenes.get(key);
        map[key] = {
          clave: key,
          vendedor: nombre,
          email: email,
          totalRFQs: 0,
          cotizadas: 0,
          anulaciones: r?.anulaciones ?? 0,
          ventasPerdidas: r?.ventasPerdidas ?? 0,
          rechazos: r?.rechazos ?? 0,
          ganadas: r?.ganadas ?? 0,
          cerrados: r?.cerrados ?? 0,
          abiertos: r?.abiertos ?? 0,
          conversion: r ? r.conversion : null,
          solicitudesGanadas: r?.solicitudesGanadas ?? 0,
          solicitudesParciales: r?.solicitudesParciales ?? 0,
          pendientes: 0,
          montoCotizado: 0,
          montoPedidos: 0,
          totalDiasRespuesta: 0,
          rfqConTiempoRespuesta: 0,
          totalDiasCierre: 0,
          pedidosConTiempoCierre: 0,
          enSeguimiento: 0,
          fasesSeguimiento: {}
        };
      } else {
        // Mantener el nombre más largo (como el Historial) y el primer correo que no esté vacío
        if (nombre.length > map[key].vendedor.length) map[key].vendedor = nombre;
        if (!map[key].email && email) map[key].email = email;
      }

      const item = map[key];
      item.totalRFQs++;
      acumularFaseSeguimiento(item, obtenerFaseSolicitudCacheada(s)?.fase);

      // "Cotizadas" y "Pendientes" siguen contando el estado guardado de la solicitud (no son parte de F8d)
      const est = s.estado || 'Pendiente';
      if (est === 'Pendiente') item.pendientes++;
      if (['Cotizado', 'Cotizado Parcial', 'Pedido', 'Pedido Parcial'].includes(est)) item.cotizadas++;

      // Montos: "Monto Cotizado" suma todos los ítems con precio; "Monto en Pedidos" solo los ítems Ganado (pedido confirmado)
      const montos = montosDeSolicitud(s);
      item.montoCotizado += montos.total;
      item.montoPedidos += montos.pedidos;

      // Fechas de cotización y avances
      const fInicio = parseDate(s.fechaS || s.fechaCreacion);
      let fCot = parseDate(s.fechaCotizacion || s.fechaRespuesta);
      if (!fCot && Array.isArray(s.productos)) {
        const itemConCot = s.productos.find(p => p.fechaCotizacion);
        if (itemConCot) {
          fCot = parseDate(itemConCot.fechaCotizacion);
        }
      }

      // 1. Métrica de Comprador: Tiempo de respuesta (Creación -> Cotización / Avances)
      if (fInicio && fCot && fCot >= fInicio) {
        const diasResp = (fCot.getTime() - fInicio.getTime()) / (1000 * 3600 * 24);
        item.totalDiasRespuesta += diasResp;
        item.rfqConTiempoRespuesta++;
      }

      // 2. Métrica del Vendedor: Tiempo de cierre (Cotización confirmada -> Pedido)
      const fPedido = parseDate(
        s.fechaPedido || s.fechaOC || s.fechaOrdenCompra ||
        (Array.isArray(s.productos) ? (s.productos.find(p => p.fechaPedido || p.fechaOC)?.fechaPedido || s.productos.find(p => p.fechaPedido || p.fechaOC)?.fechaOC) : null)
      );
      if (fCot && fPedido && fPedido >= fCot) {
        const diasCierre = (fPedido.getTime() - fCot.getTime()) / (1000 * 3600 * 24);
        item.totalDiasCierre += diasCierre;
        item.pedidosConTiempoCierre++;
      }
    });

    return Object.values(map);
  }, [solicitudes, clienteFilter, filtroPeriodo, rangoEsteMes]);

  // Filtrado por búsqueda
  const vendedoresFiltrados = useMemo(() => {
    if (!searchTerm.trim()) return datosVendedores;
    const term = normalizarBusqueda(searchTerm);
    return datosVendedores.filter(v => 
      normalizarBusqueda(v.vendedor).includes(term) || 
      normalizarBusqueda(v.email).includes(term)
    );
  }, [datosVendedores, searchTerm]);

  // Ordenamiento
  const vendedoresOrdenados = useMemo(() => {
    return [...vendedoresFiltrados].sort((a, b) => {
      if (criterioOrden === 'pedidos') return b.solicitudesGanadas - a.solicitudesGanadas || b.totalRFQs - a.totalRFQs;
      if (criterioOrden === 'efectividad') {
        // Conversión por ítems; los vendedores sin ítems cerrados ("—") van al final
        if (a.conversion === null || b.conversion === null) return (a.conversion === null ? 1 : 0) - (b.conversion === null ? 1 : 0) || b.totalRFQs - a.totalRFQs;
        return b.conversion - a.conversion || b.totalRFQs - a.totalRFQs;
      }
      if (criterioOrden === 'monto') return b.montoCotizado - a.montoCotizado;
      if (criterioOrden === 'decisiones') return (b.ventasPerdidas + b.rechazos + b.anulaciones) - (a.ventasPerdidas + a.rechazos + a.anulaciones) || b.totalRFQs - a.totalRFQs;
      return b.totalRFQs - a.totalRFQs;
    });
  }, [vendedoresFiltrados, criterioOrden]);

  const totalPages = Math.max(1, Math.ceil(vendedoresOrdenados.length / itemsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedVendedores = vendedoresOrdenados.slice((safeCurrentPage - 1) * itemsPerPage, safeCurrentPage * itemsPerPage);

  /** Exportar: cuerpo idéntico al anterior (solo movido de lugar). */
  const exportarMovimientosVendedores = () => {
    let movs = extraerTodosLosMovimientos(solicitudes, ordenesCompra);
    if (clienteFilter) {
      const termCli = normalizarBusqueda(clienteFilter);
      movs = movs.filter(m => normalizarBusqueda(m.cliente || '').includes(termCli));
    }
    if (searchTerm.trim()) {
      const term = normalizarBusqueda(searchTerm);
      movs = movs.filter(m =>
        normalizarBusqueda(m.vendedor || '').includes(term)
      );
    }
    const periodoLabel = (searchTerm.trim()
      ? `Todos los registros | Búsqueda vendedor: "${searchTerm.trim()}"`
      : 'Todos los registros de vendedores') + (clienteFilter ? ` | Cliente: "${clienteFilter.trim()}"` : '');
    exportarMovimientosExcel(movs, 'movimientos_vendedores', {
      titulo: 'CONTROL DE LOGÍSTICA - MOVIMIENTOS POR VENDEDORES',
      periodoLabel
    });
  };

  // Bloqueo estricto para rol vendedor
  if (role === 'vendedor') {
    return <Navigate to="/vendedor" replace />;
  }

  return (
    <PageContainer className="animate-in fade-in duration-300 space-y-5 pb-12">
      <PageHeader
        onBack={() => navigate('/analisis')}
        backLabel="Volver a Análisis"
        title="Rendimiento por Vendedor"
        statusChip={
          <Etiqueta dominio="rol" valor={theme.key}>
            Comercial
          </Etiqueta>
        }
        subtitle="Métricas de conversión y volumen comercial"
      />


      {/* BARRA DE FILTROS: búsqueda, orden, exportar y contador */}
      <BarraFiltros
        busquedaEnBarraMovil
        resultados={vendedoresFiltrados.length}
        filtrosActivos={criterioOrden !== ORDEN_INICIAL_VENDEDORES ? 1 : 0}
        encabezado={clienteFilter ? (
          <ChipsFiltroContexto plana cliente={clienteFilter} onQuitarCliente={() => { setClienteFilter(''); setCurrentPage(1); }} />
        ) : null}
        busqueda={(
          <FiltroBusqueda
            value={searchTerm}
            onChange={(texto) => { setSearchTerm(texto); setCurrentPage(1); }}
            placeholder="Buscar por vendedor o correo..."
            ariaLabel="Buscar por vendedor o correo"
          />
        )}
        filtros={(
          <FiltroSegmentado
            colapsable
            peso={ANCHO_ORDEN_VENDEDORES}
            prefijo="Ordenar:"
            etiqueta="Ordenar"
            ariaLabel="Ordenar vendedores"
            opciones={OPCIONES_ORDEN_VENDEDORES}
            value={criterioOrden}
            onChange={(valor) => { setCriterioOrden(valor); setCurrentPage(1); }}
          />
        )}
        limpiar={(
          <BotonLimpiar
            activos={(searchTerm.trim() ? 1 : 0) + (criterioOrden !== ORDEN_INICIAL_VENDEDORES ? 1 : 0)}
            onClick={() => { setSearchTerm(''); setCriterioOrden(ORDEN_INICIAL_VENDEDORES); setCurrentPage(1); }}
          />
        )}
        acciones={(
          <BotonExportar
            etiqueta="Exportar movimientos"
            titulo="Exportar todos los movimientos de vendedores a Excel"
            onClick={exportarMovimientosVendedores}
          />
        )}
        extremo={<ContadorResultados prefijo="Mostrando" total={vendedoresFiltrados.length} singular="vendedor" plural="vendedores" />}
      />

      {paginatedVendedores.length === 0 ? (
        <div className="surface text-center py-16 text-slate-400 text-xs font-medium rounded-2xl">
          No se encontraron vendedores con los filtros aplicados.
        </div>
      ) : (
        <>
          {/* VISTA MÓVIL (Tarjetas) */}
          <div className="md:hidden space-y-3">
            {paginatedVendedores.map((v, idx) => {
              const numGlobal = (currentPage - 1) * itemsPerPage + idx + 1;
              return (
                <div key={v.clave} className="surface p-4 rounded-2xl space-y-3 relative">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center font-bold text-slate-700 shrink-0 border border-slate-200/60">
                        {v.vendedor[0] || 'V'}
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-900 text-sm line-clamp-1">{v.vendedor}</h3>
                        {v.email && <p className="text-[10px] text-slate-500 line-clamp-1">{v.email}</p>}
                      </div>
                    </div>
                    <Etiqueta tono="neutral" mono className="shrink-0">#{numGlobal}</Etiqueta>
                  </div>
                  
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="bg-slate-50 p-2 rounded-xl border border-slate-100 flex flex-col items-center justify-center text-center">
                      <span className="text-[10px] text-slate-400 font-medium">solicitudes</span>
                      <span className="font-bold font-mono text-slate-700">{v.totalRFQs}</span>
                    </div>
                    <div className="bg-blue-50/50 p-2 rounded-xl border border-blue-100/50 flex flex-col items-center justify-center text-center">
                      <span className="text-[10px] text-blue-600/70 font-medium">Cotizadas</span>
                      <span className="font-bold font-mono text-blue-700">{v.cotizadas}</span>
                    </div>
                    <div className="bg-emerald-50/50 p-2 rounded-xl border border-emerald-100/50 flex flex-col items-center justify-center text-center">
                      <span className="text-[10px] text-emerald-600/70 font-medium" title={TITULO_GANADAS}>Ganadas</span>
                      <div className="flex items-center gap-1">
                        <span className="font-bold font-mono text-emerald-700">{v.solicitudesGanadas}</span>
                        {v.solicitudesParciales > 0 && (
                          <span className="text-[9px] font-normal text-sky-600 font-mono" title={`${v.solicitudesParciales} ${pluralizar(v.solicitudesParciales, 'solicitud parcial', 'solicitudes parciales')}`}>
                            +{v.solicitudesParciales}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  <DecisionSummaryMobile
                    counts={v}
                    basePath={`/analisis/vendedor/${encodeURIComponent(v.vendedor)}`}
                    navigate={navigate}
                  />
                  <div className="space-y-1.5 border-t border-slate-100 pt-2 text-[11px]">
                    {v.enSeguimiento > 0 && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">En seguimiento de cliente</span>
                        <button
                          type="button"
                          onClick={() => navigate(`/analisis/vendedor/${encodeURIComponent(v.vendedor)}?seguimiento=1`)}
                          aria-label={`Ver ${v.enSeguimiento} ${pluralizar(v.enSeguimiento, 'solicitud', 'solicitudes')} en seguimiento de ${v.vendedor}`}
                          className="inline-flex rounded-lg cursor-pointer transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <Etiqueta tono="seguimiento" titulo={describirFasesSeguimiento(v.fasesSeguimiento)}>{v.enSeguimiento > 0 ? `${v.enSeguimiento} ${pluralizar(v.enSeguimiento, 'solicitud', 'solicitudes')}` : null}</Etiqueta>
                        </button>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Monto Cotizado</span>
                      <span className="font-mono font-bold text-slate-800">{formatearDinero(v.montoCotizado)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Monto en Pedidos</span>
                      <span className="font-mono font-bold text-slate-800">{formatearDinero(v.montoPedidos)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Conversión</span>
                      <span className="font-mono font-bold text-slate-800" title={describirConversionEntidad(v)}>{formatearConversion(v.conversion)}</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100">
                    <button 
                      onClick={() => navigate(`/analisis/vendedor/${encodeURIComponent(v.vendedor)}`)} 
                      className="w-full py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80 rounded-xl text-xs font-bold transition-colors shadow-xs"
                    >
                      Ver Historial
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* VISTA DESKTOP (Tabla original) */}
          <div className="surface hidden md:flex rounded-2xl overflow-hidden flex-col">
            <div
              ref={scrollContainerRef}
              onMouseDown={handleDragStart}
              onMouseMove={handleDragMove}
              onMouseUp={handleDragEnd}
              onMouseLeave={handleDragEnd}
              className="overflow-x-auto overflow-y-auto overscroll-contain cursor-grab active:cursor-grabbing select-none h-[52vh] min-h-95 max-h-155 sm:h-[56vh] lg:h-[60vh]"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
            <table className="min-w-full w-max text-left text-xs">
              <thead className="sticky top-0 z-10">
                <tr className="tf-tabla-head">
                  <th className="py-2.5 px-3.5 whitespace-nowrap">#</th>
                  <th className="py-2.5 px-3.5 whitespace-nowrap">Vendedor</th>
                  <th className="py-2.5 px-3.5 text-center whitespace-nowrap">Total Solicitudes</th>
                  <th className="py-2.5 px-3.5 text-center whitespace-nowrap">Cotizadas</th>
                  <th className="py-2.5 px-3.5 text-center whitespace-nowrap" title={TITULO_EN_SEGUIMIENTO}>En seguimiento</th>
                  <th className="py-2.5 px-3.5 text-center whitespace-nowrap" title={TITULO_GANADAS}>Ganadas</th>
                  <th className="py-2.5 px-3.5 text-center whitespace-nowrap">Anulaciones</th>
                  <th className="py-2.5 px-3.5 text-center whitespace-nowrap">Ventas perdidas</th>
                  <th className="py-2.5 px-3.5 text-center whitespace-nowrap">Rechazos</th>
                  <th className="py-2.5 px-3.5 text-center whitespace-nowrap" title={TITULO_CONVERSION}>Conversión</th>
                  <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Monto Cotizado</th>
                  <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Monto en Pedidos</th>
                  <th className="py-2.5 px-3.5 text-center whitespace-nowrap" title="Tiempo promedio que toma compras en cotizar la solicitud (Creación → Cotización / Avances)">Resp. Comprador</th>
                  <th className="py-2.5 px-3.5 text-center whitespace-nowrap" title="Tiempo promedio que toma el vendedor en cerrar la venta desde la cotización (Cotización → Pedido)">Cierre Vendedor</th>
                  <th className="py-2.5 px-3.5 text-center whitespace-nowrap">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {paginatedVendedores.map((v, idx) => {
                  const numGlobal = (currentPage - 1) * itemsPerPage + idx + 1;

                  const respInfo = formatearTiempoRespuesta(
                    v.rfqConTiempoRespuesta > 0 ? (v.totalDiasRespuesta / v.rfqConTiempoRespuesta) : null
                  );
                  const cierreInfo = formatearTiempoCierre(
                    v.pedidosConTiempoCierre > 0 ? (v.totalDiasCierre / v.pedidosConTiempoCierre) : null
                  );

                  return (
                    <tr key={v.clave} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3.5 text-slate-400 font-mono text-[11px] whitespace-nowrap">
                        {numGlobal}
                      </td>
                      <td className="py-2.5 px-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/analisis/vendedor/${encodeURIComponent(v.vendedor)}`)}
                            className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-800 hover:text-white text-slate-700 flex items-center justify-center font-bold text-xs shrink-0 cursor-pointer transition-colors"
                            title={`Ver historial de ${v.vendedor}`}
                          >
                            {v.vendedor[0] || 'V'}
                          </button>
                          <div>
                            <button
                              type="button"
                              onClick={() => navigate(`/analisis/vendedor/${encodeURIComponent(v.vendedor)}`)}
                              className="font-semibold text-slate-800 hover:text-primary-strong text-xs block text-left transition-colors cursor-pointer"
                              title={`Ver historial de ${v.vendedor}`}
                            >
                              {v.vendedor}
                            </button>
                            {v.email && (
                              <span className="text-[10px] text-slate-400 font-medium block text-left">
                                {v.email}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3.5 text-center font-mono text-slate-600 whitespace-nowrap">
                        {v.totalRFQs}
                      </td>
                      <td className="py-2.5 px-3.5 text-center font-mono text-slate-600 whitespace-nowrap">
                        {v.cotizadas}
                      </td>
                      <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                        {v.enSeguimiento > 0
                          ? <button
                              type="button"
                              onClick={() => navigate(`/analisis/vendedor/${encodeURIComponent(v.vendedor)}?seguimiento=1`)}
                              aria-label={`Ver ${v.enSeguimiento} ${pluralizar(v.enSeguimiento, 'solicitud', 'solicitudes')} en seguimiento de ${v.vendedor}`}
                              className="inline-flex rounded-lg cursor-pointer transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                            >
                              <Etiqueta tono="seguimiento" titulo={describirFasesSeguimiento(v.fasesSeguimiento)}>{v.enSeguimiento > 0 ? `${v.enSeguimiento}` : null}</Etiqueta>
                            </button>
                          : <span className="font-mono text-slate-300 text-xs">---</span>}
                      </td>
                      <td className="py-2.5 px-3.5 text-center font-mono font-bold text-emerald-700 whitespace-nowrap">
                        <span>{v.solicitudesGanadas}</span>
                        {v.solicitudesParciales > 0 && (
                          <span className="text-[10px] font-normal text-sky-600 block" title={`${v.solicitudesParciales} ${pluralizar(v.solicitudesParciales, 'solicitud parcial', 'solicitudes parciales')}`}>
                            +{v.solicitudesParciales} parc.
                          </span>
                        )}
                      </td>
                        <DecisionSummaryColumns counts={v} basePath={`/analisis/vendedor/${encodeURIComponent(v.vendedor)}`} navigate={navigate} />
                      <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                        <Etiqueta tono={v.conversion === null ? 'suave' : 'neutral'} mono titulo={describirConversionEntidad(v)}>{formatearConversion(v.conversion)}</Etiqueta>
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {formatearDinero(v.montoCotizado)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono font-semibold text-slate-800 whitespace-nowrap">
                        {formatearDinero(v.montoPedidos)}
                      </td>
                      <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                        {respInfo.valor === '---' ? (
                          <span className="font-mono text-slate-400 text-xs">---</span>
                        ) : respInfo.esRapido ? (
                          <Etiqueta tono="azul" tamano="normal" mono title={`Compras cotizó en ${respInfo.valor} ${respInfo.unidad} (${respInfo.subtexto || 'Creación → Cotización'})`}>
                            <Clock size={11} className="shrink-0 text-blue-600" />
                            {respInfo.textoCorto}
                          </Etiqueta>
                        ) : (
                          <span 
                            className="font-mono text-slate-600 text-xs font-semibold"
                            title={`Compras cotizó en ${respInfo.valor} ${respInfo.unidad}`}
                          >
                            {respInfo.textoCorto}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                        {cierreInfo.valor === '---' ? (
                          <span className="font-mono text-slate-400 text-xs">---</span>
                        ) : cierreInfo.esRapido ? (
                          <Etiqueta tono="exito" tamano="normal" mono title={`Vendedor cerró pedido en ${cierreInfo.valor} ${cierreInfo.unidad} (${cierreInfo.subtexto})`}>
                            <Zap size={11} className="shrink-0" />
                            {cierreInfo.textoCorto}
                          </Etiqueta>
                        ) : (
                          <span 
                            className="font-mono text-slate-600 text-xs font-semibold"
                            title={`Vendedor cerró pedido en ${cierreInfo.valor} ${cierreInfo.unidad}`}
                          >
                            {cierreInfo.textoCorto}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => navigate(`/analisis/vendedor/${encodeURIComponent(v.vendedor)}`)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-800 hover:text-white text-slate-600 font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Historial →
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </div>
        </>
      )}

      <TablePagination
        page={safeCurrentPage}
        totalPages={totalPages}
        totalItems={vendedoresFiltrados.length}
        noun="vendedores"
        onPageChange={setCurrentPage}
      />
    </PageContainer>
  );
};
