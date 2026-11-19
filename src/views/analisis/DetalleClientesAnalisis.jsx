import React, { useState, useMemo, useEffect } from 'react';
import { pluralizar } from '../../utils/pluralizar';
import { useNavigate, Navigate } from 'react-router-dom';
import { ArrowLeft, Building } from 'lucide-react';
import { exportarTodosLosMovimientosExcel } from '../../utils/exportarExcel';
import { normalizarBusqueda } from '../../utils/normalizers';
import { Etiqueta } from '../../components/Etiqueta';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { BarraFiltros, BotonExportar, BotonLimpiar, ContadorResultados, FiltroBusqueda, FiltroSegmentado } from '../../components/filtros';
import { acumularFaseSeguimiento, describirFasesSeguimiento, obtenerFaseSolicitudCacheada } from '../../utils/faseSeguimiento';
import { getRoleTheme } from './theme';
import { claveCliente, describirConversionEntidad, montosDeSolicitud, nombreCliente, resumirEntidades } from './utils/resumenEntidades';
import { formatearConversion } from './utils/resumenProductos';
import { DecisionSummaryMobile, DecisionSummaryColumns } from './components/DecisionSummary';
import { ChipsFiltroContexto } from './components/ChipsFiltroContexto';
import { cumpleFiltroPeriodoAnalisis } from './utils/periodoAnalisis';
import { useSessionState } from '../../hooks/usePersistedState';
import {
  getHoyElSalvador,
  cargarFiltroPeriodoStorage
} from '../../utils/dateValidation';
import { TablePagination } from '../../components/ui/TablePagination';

/** Opciones de "Ordenar" (mismo orden y rótulos que antes). El peso reserva el ancho de la fila de botones en la barra. */
const OPCIONES_ORDEN_CLIENTES = [
  { value: 'total', label: 'Más Solicitudes' },
  { value: 'pedidos', label: 'Más ganadas' },
  { value: 'monto', label: 'Mayor Monto' },
  { value: 'anulaciones', label: 'Más anulaciones' },
  { value: 'decisiones', label: 'Más ventas perdidas' }
];
const ANCHO_ORDEN_CLIENTES = 5;
const TITULO_GANADAS = 'Solicitudes con todos sus ítems ganados; "+N parc." son solicitudes con ítems ganados y otros sin ganar';
const TITULO_CONVERSION = 'Ítems ganados ÷ ítems cerrados (ganados, ventas perdidas, rechazos y anulaciones); los ítems abiertos no cuentan';
const ORDEN_INICIAL_CLIENTES = 'total';

export const DetalleClientesAnalisis = ({ role, solicitudes = [], ordenesCompra = [] }) => {
  const navigate = useNavigate();
  const theme = useMemo(() => getRoleTheme(role), [role]);
  const [searchTerm, setSearchTerm] = useSessionState('analisis_clientes_dir_search', '');
  // Filtro de vendedor que llega desde el dashboard (clave compartida con Análisis, Productos, Solicitudes y los Historiales)
  const [vendedorFilter, setVendedorFilter] = useSessionState('analisis_vendedor_filter', '');
  const [criterioOrden, setCriterioOrden] = useSessionState('analisis_clientes_dir_orden', ORDEN_INICIAL_CLIENTES); // 'total' | 'pedidos' | 'monto' | 'anulaciones' | 'decisiones'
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

  // Agrupar solicitudes por cliente (sin duplicados por mayúsculas, tildes o espacios). Las cifras de ítems y de solicitudes ganadas salen de
  // `resumirEntidades` (la misma regla de los Historiales, F8d); aquí solo se filtra y se suman el seguimiento, los estados guardados y los montos.
  const todosLosClientes = useMemo(() => {
    const ahora = new Date();
    const filtradas = solicitudes.filter((s) => {
      // Filtro por fecha (respeta el período seleccionado en el dashboard)
      const fechaSol = parseDate(s.fechaS || s.fechaCreacion);
      if (!cumpleFiltroPeriodoAnalisis({ fecha: fechaSol, filtroPeriodo, rangoEsteMes, ahora })) return false;
      return !vendedorFilter || s.vendedorNombre === vendedorFilter;
    });
    const resumenes = new Map(resumirEntidades(filtradas, claveCliente).map((r) => [r.clave, r]));

    const map = {};
    filtradas.forEach((s) => {
      const nombre = nombreCliente(s);
      const key = claveCliente(s);
      if (!map[key]) {
        // Un cliente cuyas solicitudes no traen ítems sigue en la lista (con ceros y conversión "—").
        const r = resumenes.get(key);
        map[key] = {
          clave: key,
          cliente: nombre,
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
          montoTotal: 0,
          montoPedidos: 0,
          enSeguimiento: 0,
          fasesSeguimiento: {},
          solicitudesList: []
        };
      } else if (nombre.length > map[key].cliente.length) {
        // Mantener la versión con formato más completo/legible si difiere
        map[key].cliente = nombre;
      }

      const item = map[key];
      item.totalRFQs++;
      item.solicitudesList.push(s);
      acumularFaseSeguimiento(item, obtenerFaseSolicitudCacheada(s)?.fase);

      // "Cotizadas" y "Pendientes" siguen contando el estado guardado de la solicitud (no son parte de F8d)
      const est = s.estado || 'Pendiente';
      if (est === 'Pendiente') item.pendientes++;
      if (['Cotizado', 'Cotizado Parcial', 'Pedido', 'Pedido Parcial'].includes(est)) item.cotizadas++;

      // Montos: el volumen estimado cuenta todos los ítems con precio; "Monto en Pedidos" solo los ítems Ganado (pedido confirmado)
      const montos = montosDeSolicitud(s);
      item.montoTotal += montos.total;
      item.montoPedidos += montos.pedidos;
    });

    return Object.values(map);
  }, [solicitudes, vendedorFilter, filtroPeriodo, rangoEsteMes]);

  // Solicitudes que exporta el Excel sin búsqueda: todas, o solo las del vendedor filtrado
  const solicitudesContexto = useMemo(
    () => (vendedorFilter ? solicitudes.filter((s) => s.vendedorNombre === vendedorFilter) : solicitudes),
    [solicitudes, vendedorFilter]
  );

  // Filtrado por búsqueda
  const clientesFiltrados = useMemo(() => {
    if (!searchTerm.trim()) return todosLosClientes;
    const term = normalizarBusqueda(searchTerm);
    return todosLosClientes.filter(c => normalizarBusqueda(c.cliente).includes(term));
  }, [todosLosClientes, searchTerm]);

  // Ordenamiento
  const clientesOrdenados = useMemo(() => {
    return [...clientesFiltrados].sort((a, b) => {
      if (criterioOrden === 'pedidos') {
        return b.solicitudesGanadas - a.solicitudesGanadas || b.totalRFQs - a.totalRFQs;
      }
      if (criterioOrden === 'monto') {
        return b.montoTotal - a.montoTotal;
      }
      if (criterioOrden === 'anulaciones') {
        return b.anulaciones - a.anulaciones || b.totalRFQs - a.totalRFQs;
      }
      if (criterioOrden === 'decisiones') {
        return (b.ventasPerdidas + b.rechazos + b.anulaciones) - (a.ventasPerdidas + a.rechazos + a.anulaciones) || b.totalRFQs - a.totalRFQs;
      }
      return b.totalRFQs - a.totalRFQs;
    });
  }, [clientesFiltrados, criterioOrden]);

  const totalPages = Math.max(1, Math.ceil(clientesOrdenados.length / itemsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedClientes = clientesOrdenados.slice((safeCurrentPage - 1) * itemsPerPage, safeCurrentPage * itemsPerPage);

  const formatearDinero = (val) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(val || 0);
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
        title="Directorio de Clientes"
        statusChip={
          <Etiqueta dominio="rol" valor={theme.key}>
            Directorio
          </Etiqueta>
        }
        subtitle={<>Análisis consolidado por cliente ({todosLosClientes.length} empresas registradas)</>}
      />


      {/* BARRA DE FILTROS: búsqueda, orden, exportar y contador */}
      <BarraFiltros
        busquedaEnBarraMovil
        resultados={clientesFiltrados.length}
        filtrosActivos={criterioOrden !== ORDEN_INICIAL_CLIENTES ? 1 : 0}
        encabezado={vendedorFilter ? (
          <ChipsFiltroContexto plana vendedor={vendedorFilter} onQuitarVendedor={() => { setVendedorFilter(''); setCurrentPage(1); }} />
        ) : null}
        busqueda={(
          <FiltroBusqueda
            value={searchTerm}
            onChange={(texto) => { setSearchTerm(texto); setCurrentPage(1); }}
            placeholder="Buscar por nombre de cliente..."
            ariaLabel="Buscar por nombre de cliente"
          />
        )}
        filtros={(
          <FiltroSegmentado
            colapsable
            peso={ANCHO_ORDEN_CLIENTES}
            prefijo="Ordenar:"
            etiqueta="Ordenar"
            ariaLabel="Ordenar clientes"
            opciones={OPCIONES_ORDEN_CLIENTES}
            value={criterioOrden}
            onChange={(valor) => { setCriterioOrden(valor); setCurrentPage(1); }}
          />
        )}
        limpiar={(
          <BotonLimpiar
            activos={(searchTerm.trim() ? 1 : 0) + (criterioOrden !== ORDEN_INICIAL_CLIENTES ? 1 : 0)}
            onClick={() => { setSearchTerm(''); setCriterioOrden(ORDEN_INICIAL_CLIENTES); setCurrentPage(1); }}
          />
        )}
        acciones={(
          <BotonExportar
            etiqueta="Exportar movimientos"
            titulo="Exportar todos los movimientos de clientes a Excel"
            onClick={() => {
          const solsAExportar = searchTerm.trim()
            ? clientesFiltrados.flatMap(c => c.solicitudesList || [])
            : solicitudesContexto;
          const periodoLabel = (searchTerm.trim()
            ? `Todos los registros | Búsqueda cliente: "${searchTerm.trim()}"`
            : 'Todos los registros de clientes') + (vendedorFilter ? ` | Vendedor: ${vendedorFilter}` : '');
          exportarTodosLosMovimientosExcel(solsAExportar, ordenesCompra, 'movimientos_clientes', {
            titulo: 'CONTROL DE LOGÍSTICA - MOVIMIENTOS POR CLIENTES',
            periodoLabel
          });
            }}
          />
        )}
        extremo={<ContadorResultados prefijo="Mostrando" total={clientesFiltrados.length} singular="cliente" plural="clientes" />}
      />

      {paginatedClientes.length === 0 ? (
        <div className="surface text-center py-16 text-slate-400 text-xs font-medium rounded-2xl">
          No se encontraron clientes con el filtro aplicado.
        </div>
      ) : (
        <>
          {/* VISTA MÓVIL (Tarjetas) */}
          <div className="md:hidden space-y-3">
            {paginatedClientes.map((c, idx) => {
              const numGlobal = (currentPage - 1) * itemsPerPage + idx + 1;
              return (
                <div key={c.clave} className="surface p-4 rounded-2xl space-y-3 relative">
                  <div className="flex justify-between items-start">
                    <div 
                      className="flex items-center gap-3 cursor-pointer group"
                      onClick={() => navigate(`/analisis/cliente/${encodeURIComponent(c.cliente)}`)}
                    >
                      <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center font-bold text-slate-700 shrink-0 border border-slate-200/60 group-hover:bg-slate-800 group-hover:text-white transition-colors">
                        <Building size={20} />
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-900 text-sm line-clamp-1 group-hover:text-primary-strong transition-colors">{c.cliente}</h3>
                      </div>
                    </div>
                    <Etiqueta tono="neutral" mono className="shrink-0">#{numGlobal}</Etiqueta>
                  </div>
                  
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="bg-slate-50 p-2 rounded-xl border border-slate-100 flex flex-col items-center justify-center text-center">
                      <span className="text-[10px] text-slate-400 font-medium">solicitudes</span>
                      <span className="font-bold font-mono text-slate-700">{c.totalRFQs}</span>
                    </div>
                    <div className="bg-blue-50/50 p-2 rounded-xl border border-blue-100/50 flex flex-col items-center justify-center text-center">
                      <span className="text-[10px] text-blue-600/70 font-medium">Cotizadas</span>
                      <span className="font-bold font-mono text-blue-700">{c.cotizadas}</span>
                    </div>
                    <div className="bg-emerald-50/50 p-2 rounded-xl border border-emerald-100/50 flex flex-col items-center justify-center text-center">
                      <span className="text-[10px] text-emerald-600/70 font-medium" title={TITULO_GANADAS}>Ganadas</span>
                      <div className="flex items-center gap-1">
                        <span className="font-bold font-mono text-emerald-700">{c.solicitudesGanadas}</span>
                        {c.solicitudesParciales > 0 && (
                          <span className="text-[9px] font-normal text-sky-600 font-mono" title={`${c.solicitudesParciales} ${pluralizar(c.solicitudesParciales, 'solicitud parcial', 'solicitudes parciales')}`}>
                            +{c.solicitudesParciales} parc.
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  <DecisionSummaryMobile
                    counts={c}
                    basePath={`/analisis/cliente/${encodeURIComponent(c.cliente)}`}
                    navigate={navigate}
                  />
                  <div className="space-y-1.5 border-t border-slate-100 pt-2 text-[11px]">
                    {c.enSeguimiento > 0 && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">En seguimiento de cliente</span>
                        <button
                          type="button"
                          onClick={() => navigate(`/analisis/cliente/${encodeURIComponent(c.cliente)}?seguimiento=1`)}
                          aria-label={`Ver ${c.enSeguimiento} ${pluralizar(c.enSeguimiento, 'solicitud', 'solicitudes')} en seguimiento de ${c.cliente}`}
                          className="inline-flex rounded-lg cursor-pointer transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <Etiqueta tono="seguimiento" titulo={describirFasesSeguimiento(c.fasesSeguimiento)}>{c.enSeguimiento > 0 ? `${c.enSeguimiento} ${pluralizar(c.enSeguimiento, 'solicitud', 'solicitudes')}` : null}</Etiqueta>
                        </button>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Volumen Estimado</span>
                      <span className="font-mono font-bold text-slate-800">{formatearDinero(c.montoTotal)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Conversión</span>
                      <span className="font-mono font-bold text-slate-800" title={describirConversionEntidad(c)}>{formatearConversion(c.conversion)}</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100">
                    <button 
                      onClick={() => navigate(`/analisis/cliente/${encodeURIComponent(c.cliente)}`)} 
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
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="tf-tabla-head">
                    <th className="py-2.5 px-3.5 whitespace-normal">#</th>
                    <th className="py-2.5 px-3.5 whitespace-normal">Cliente</th>
                    <th className="py-2.5 px-3.5 text-center whitespace-normal">Total Solicitudes</th>
                    <th className="py-2.5 px-3.5 text-center whitespace-normal">Cotizadas</th>
                    <th className="py-2.5 px-3.5 text-center whitespace-nowrap" title="Solicitudes cotizadas en revisión, prórroga o vencidas">En seguimiento</th>
                    <th className="py-2.5 px-3.5 text-center whitespace-normal">Anulaciones</th>
                    <th className="py-2.5 px-3.5 text-center whitespace-normal">Ventas perdidas</th>
                    <th className="py-2.5 px-3.5 text-center whitespace-normal">Rechazos</th>
                    <th className="py-2.5 px-3.5 text-center whitespace-nowrap" title={TITULO_GANADAS}>Ganadas</th>
                    <th className="py-2.5 px-3.5 text-center whitespace-normal" title={TITULO_CONVERSION}>Conversión</th>
                    <th className="py-2.5 px-3.5 text-right whitespace-normal">Volumen Estimado</th>
                    <th className="py-2.5 px-3.5 text-center whitespace-normal">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {paginatedClientes.map((c, idx) => {
                    const numGlobal = (currentPage - 1) * itemsPerPage + idx + 1;
                    return (
                      <tr key={c.clave} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-3.5 text-slate-400 font-mono text-[11px]">
                          {numGlobal}
                        </td>
                        <td className="py-2.5 px-3.5">
                          <div 
                            className="flex items-center gap-2 cursor-pointer group"
                            onClick={() => navigate(`/analisis/cliente/${encodeURIComponent(c.cliente)}`)}
                            title={`Ver historial de ${c.cliente}`}
                          >
                            <div className="w-6 h-6 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center font-bold text-[10px] shrink-0 group-hover:bg-slate-800 group-hover:text-white transition-colors">
                              <Building size={12} />
                            </div>
                            <span className="font-semibold text-slate-800 text-xs truncate max-w-[240px] group-hover:text-slate-900 transition-colors">
                              {c.cliente}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3.5 text-center font-mono text-slate-600">
                          {c.totalRFQs}
                        </td>
                        <td className="py-2.5 px-3.5 text-center font-mono text-slate-600">
                          {c.cotizadas}
                        </td>
                        <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                          {c.enSeguimiento > 0
                            ? <button
                                type="button"
                                onClick={() => navigate(`/analisis/cliente/${encodeURIComponent(c.cliente)}?seguimiento=1`)}
                                aria-label={`Ver ${c.enSeguimiento} ${pluralizar(c.enSeguimiento, 'solicitud', 'solicitudes')} en seguimiento de ${c.cliente}`}
                                className="inline-flex rounded-lg cursor-pointer transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                              >
                                <Etiqueta tono="seguimiento" titulo={describirFasesSeguimiento(c.fasesSeguimiento)}>{c.enSeguimiento > 0 ? `${c.enSeguimiento}` : null}</Etiqueta>
                              </button>
                            : <span className="font-mono text-slate-300 text-xs">---</span>}
                        </td>
                        <DecisionSummaryColumns counts={c} basePath={`/analisis/cliente/${encodeURIComponent(c.cliente)}`} navigate={navigate} />
                        <td className="py-2.5 px-3.5 text-center font-mono font-bold text-emerald-700 whitespace-nowrap">
                          <span>{c.solicitudesGanadas}</span>
                          {c.solicitudesParciales > 0 && (
                            <span className="text-[10px] font-normal text-sky-600 block" title={`${c.solicitudesParciales} ${pluralizar(c.solicitudesParciales, 'solicitud parcial', 'solicitudes parciales')}`}>
                              +{c.solicitudesParciales} parc.
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 text-center">
                          <Etiqueta tono={c.conversion === null ? 'suave' : 'neutral'} mono titulo={describirConversionEntidad(c)}>{formatearConversion(c.conversion)}</Etiqueta>
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-semibold text-slate-900">
                          {formatearDinero(c.montoTotal)}
                        </td>
                        <td className="py-2.5 px-3.5 text-center">
                          <button
                            type="button"
                            onClick={() => navigate(`/analisis/cliente/${encodeURIComponent(c.cliente)}`)}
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
        totalItems={clientesFiltrados.length}
        noun="clientes"
        onPageChange={setCurrentPage}
      />
    </PageContainer>
  );
};
