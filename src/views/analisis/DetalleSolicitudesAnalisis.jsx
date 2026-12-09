import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useNavigate, Navigate } from 'react-router-dom';
import { ArrowLeft, Package, ExternalLink, Calendar, User, Building, Link as LinkIcon, CheckCircle2, Ban, MessageCircleQuestion } from 'lucide-react';
import { exportarTodosLosMovimientosExcel } from '../../utils/exportarExcel';
import { MotivoAnulacionModal } from '../../components/MotivoAnulacionModal';
import { Etiqueta } from '../../components/Etiqueta';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { normalizarBusqueda } from '../../utils/normalizers';
import { getRoleTheme } from './theme';
import { resultadoSolicitud } from '../../utils/resultadoSolicitud';
import { claveResultadoSolicitud } from './utils/claveResultadoSolicitud';
import { TITULO_ESTADO_SEGUN_ITEMS, esPestanaPorEstado, estadoRecalculadoSiDifiere, perteneceAPestanaPorEstado, textoEstadoSegunItems } from './utils/pestanaSolicitud';
import { decisionItem, tienePerdida } from './utils/perdidasPorItem';
import { useSessionState } from '../../hooks/usePersistedState';
import { obtenerFaseSolicitudCacheada } from '../../utils/faseSeguimiento';
import {
  getHoyElSalvador,
  getAnioActualElSalvador,
  parseInicioDiaElSalvador,
  parseFinDiaElSalvador,
  cargarFiltroPeriodoStorage
} from '../../utils/dateValidation';
import { TablePagination } from '../../components/ui/TablePagination';
import { BarraFiltros, BotonExportar, BotonLimpiar, ContadorResultados, FiltroBusqueda, FiltroPestanas } from '../../components/filtros';
import { ChipsFiltroContexto } from './components/ChipsFiltroContexto';
import { AvisoFiltrosDashboard } from './components/AvisoFiltrosDashboard';
import { aplicarFiltrosDashboard, useFiltrosDashboard } from './utils/filtrosDashboardLista';

/** Aviso pequeño bajo una etiqueta de la fila ("ítems anulados" bajo Resultado; "Según ítems: ..." bajo Estado). */
const AvisoFila = ({ icono: Icono, titulo, children }) => (
  <span title={titulo} className="inline-flex items-center gap-1 text-[9px] font-semibold text-rose-500">
    {Icono && <Icono size={9} className="shrink-0" />}
    {children}
  </span>
);

export const DetalleSolicitudesAnalisis = ({ role, solicitudes = [], ordenesCompra = [] }) => {
  const { tipoEstado } = useParams();
  const navigate = useNavigate();
  const theme = useMemo(() => getRoleTheme(role), [role]);

  // 'pendiente' | 'cotizadas' | 'pedidos' | 'parciales' | 'todas'
  const [tabActual, setTabActual] = useSessionState('analisis_solicitudes_tab', tipoEstado || 'todas');

  useEffect(() => {
    document.querySelector('main')?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const btn = document.getElementById(`tab-sol-${tabActual}`);
    if (btn) btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, [tabActual]);

  useEffect(() => {
    if (tipoEstado) {
      setTabActual(tipoEstado);
    }
  }, [tipoEstado, setTabActual]);

  const [searchTerm, setSearchTerm] = useSessionState('analisis_solicitudes_search', '');
  const [vendedorFilter, setVendedorFilter] = useSessionState('analisis_vendedor_filter', '');
  const [clienteFilter, setClienteFilter] = useSessionState('analisis_cliente_search', '');
  // Filtros "Resultado" y "Seguimiento" del dashboard (sesión): se aplican en todas las pestañas y se avisan sobre la lista (F8d, commit 12)
  const { resultado: resultadoFilter, seguimiento: seguimientoFilter, textos: textosFiltrosDashboard, quitar: quitarFiltrosDashboard } = useFiltrosDashboard();
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsMotivo, setItemsMotivo] = useState([]);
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

  const formatFecha = (val) => {
    const d = parseDate(val);
    if (!d) return '---';
    return new Intl.DateTimeFormat('es-SV', {
      dateStyle: 'short',
      timeZone: 'America/El_Salvador'
    }).format(d);
  };

  const obtenerOCs = (s) => {
    const ocs = new Set();
    if (s.numeroOC) ocs.add(s.numeroOC.toString().trim());
    if (s.linkOC && !s.linkOC.startsWith('http')) ocs.add(s.linkOC.trim());
    if (Array.isArray(s.productos)) {
      s.productos.forEach((p) => {
        const num = p.numOC || p.ocRef || p.numeroOC;
        if (num) ocs.add(num.toString().trim());
      });
    }
    return Array.from(ocs);
  };

  // Decisión de un ítem con la regla única (`estadoFinalItem`) en todas las pestañas: "Ventas perdidas / rechazos" muestra los ítems de esas dos decisiones y
  // las de anuladas los ítems anulados. La pertenencia de la solicitud a la pestaña sigue su propia regla (más abajo).
  const decisionDeItem = decisionItem;
  const esItemDeLaPestana = (s, p) => {
    const decision = decisionItem(s, p);
    return tabActual === 'ventas-perdidas' ? decision === 'Venta Perdida' || decision === 'Rechazo' : decision === 'Anulado';
  };

  // Tipo de decisión de un ítem para el modal de Consulta: venta_perdida, rechazo, denegacion o anulacion. 'Denegado' es un rechazo para la regla única,
  // pero el modal lo titula "Motivo de denegación".
  const tipoDecisionDeItem = (s, p) => {
    const decision = decisionDeItem(s, p);
    if (decision === 'Venta Perdida') return 'venta_perdida';
    if (decision === 'Rechazo') return (p.estadoItem === 'Denegado' || Boolean(p.motivoDenegacion)) ? 'denegacion' : 'rechazo';
    return 'anulacion';
  };

  // Texto del motivo de un ítem (vacío si no trae ninguno). Un `motivoVentaPerdida` en texto plano también cuenta.
  const textoMotivoDeItem = (p) => {
    const ventaPerdida = typeof p.motivoVentaPerdida === 'string' ? p.motivoVentaPerdida : (p.motivoVentaPerdida?.nombre || p.motivoVentaPerdida?.motivoNombre);
    return (ventaPerdida || p.motivoAnulacion || p.motivoEstadoItem || p.motivoDenegacion || p.motivoRechazo || '').toString().trim();
  };

  // Ítems en decisión de la solicitud para la pestaña activa: son los que muestra el modal de Consulta y los que cuenta el número del botón.
  const obtenerItemsAnulados = (s) => {
    if (!Array.isArray(s.productos)) return [];
    return s.productos
      .filter((p) => esItemDeLaPestana(s, p))
      .map((p, index) => ({
        idMov: `${s.id}-${index}`,
        correlativo: s.correlativo || 'S/N',
        producto: (p.desc || p.descripcion || 'Sin descripción').trim(),
        marca: (p.marca || '').trim(),
        cliente: s.cliente || 'Consumidor Final',
        estado: decisionDeItem(s, p),
        tipoDecision: tipoDecisionDeItem(s, p),
        motivoAnulacion: textoMotivoDeItem(p)
      }));
  };

  // Filtrar según el tab activo y filtros contextuales (vendedor / cliente)
  const solicitudesPorEstado = useMemo(() => {
    const { periodo, fechaInicio, fechaFin, anioHistorico } = filtroPeriodo;
    const ahora = new Date();
    const anioActual = getAnioActualElSalvador();

    // Primero los filtros del dashboard (Resultado y Seguimiento), con las mismas funciones con que el dashboard cuenta; luego la pestaña y los demás filtros.
    return aplicarFiltrosDashboard(solicitudes, { resultado: resultadoFilter, seguimiento: seguimientoFilter }).filter((s) => {
      // Filtro por fecha (respeta el período seleccionado en el dashboard)
      const fecha = parseDate(s.fechaS || s.fechaCreacion);
      if (fecha) {
        if (periodo === 'custom') {
          if (!(fechaInicio && fechaFin && fechaInicio > fechaFin)) {
            if (fechaInicio) {
              const dInicio = parseInicioDiaElSalvador(fechaInicio);
              if (dInicio && fecha < dInicio) return false;
            }
            if (fechaFin) {
              const dFin = parseFinDiaElSalvador(fechaFin);
              if (dFin && fecha > dFin) return false;
            }
          }
        } else if (periodo === 'historico') {
          if (anioHistorico !== 'todos' && fecha.getFullYear() !== anioHistorico) return false;
        } else if (periodo !== 'all') {
          const diffDias = (ahora.getTime() - fecha.getTime()) / (1000 * 3600 * 24);
          if (periodo === '7d' && diffDias > 7) return false;
          if (periodo === '30d' && diffDias > 30) return false;
          if (periodo === '90d' && diffDias > 90) return false;
          if (periodo === 'this_month' && (fecha < rangoEsteMes.inicio || fecha >= rangoEsteMes.fin)) return false;
          if (periodo === 'this_year' && fecha.getFullYear() !== anioActual) return false;
        }
      }

      if (vendedorFilter && s.vendedorNombre !== vendedorFilter) return false;
      if (clienteFilter) {
        const term = normalizarBusqueda(clienteFilter);
        if (!normalizarBusqueda(s.cliente || '').includes(term)) return false;
      }

      if (tabActual === 'seguimiento') return Boolean(obtenerFaseSolicitudCacheada(s));

      // Pendientes, Cotizadas, Pedidos y Pedidos Parciales: por el estado RECALCULADO desde los ítems (F8c), como las filas del dashboard.
      // La columna "Estado" sigue mostrando el estado guardado.
      if (esPestanaPorEstado(tabActual)) return perteneceAPestanaPorEstado(s, tabActual);

      const est = s.estado || 'Pendiente';
      if (tabActual === 'anuladas') {
        return est === 'Anulado';
      }
      if (tabActual === 'anuladas-parcial') {
        // Solicitudes donde al menos un ítem está anulado pero la solicitud en sí no es totalmente Anulada
        return est !== 'Anulado' && Array.isArray(s.productos) && s.productos.some(p => p.estadoItem === 'Anulado');
      }
      if (tabActual === 'ventas-perdidas') {
        // Al menos un ítem en venta perdida o rechazo, con la regla única (`estadoFinalItem`): la misma de la fila del dashboard
        return tienePerdida(s);
      }
      return true;
    });
  }, [solicitudes, tabActual, vendedorFilter, clienteFilter, resultadoFilter, seguimientoFilter, filtroPeriodo, rangoEsteMes]);

  // Filtrar por término de búsqueda
  const solicitudesFiltradas = useMemo(() => {
    if (!searchTerm.trim()) return solicitudesPorEstado;
    const term = normalizarBusqueda(searchTerm);

    return solicitudesPorEstado.filter((s) => {
      const matchCorrelativo = normalizarBusqueda(s.correlativo || '').includes(term);
      const matchCliente = normalizarBusqueda(s.cliente || '').includes(term);
      const matchVendedor = normalizarBusqueda(s.vendedorNombre || '').includes(term);
      const matchProd = s.productos?.some(p => normalizarBusqueda(p.desc || '').includes(term));
      const matchOC = obtenerOCs(s).some(oc => normalizarBusqueda(oc).includes(term)) || 
                      (s.linkOC && normalizarBusqueda(s.linkOC).includes(term));
      return matchCorrelativo || matchCliente || matchVendedor || matchProd || matchOC;
    });
  }, [solicitudesPorEstado, searchTerm]);

  // Ordenar de más reciente a más antigua
  const solicitudesOrdenadas = useMemo(() => {
    return [...solicitudesFiltradas].sort((a, b) => {
      const dateA = parseDate(a.fechaS || a.fechaCreacion)?.getTime() || 0;
      const dateB = parseDate(b.fechaS || b.fechaCreacion)?.getTime() || 0;
      return dateB - dateA;
    });
  }, [solicitudesFiltradas]);

  const totalPages = Math.max(1, Math.ceil(solicitudesOrdenadas.length / itemsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedSolicitudes = solicitudesOrdenadas.slice((safeCurrentPage - 1) * itemsPerPage, safeCurrentPage * itemsPerPage);

  const irADetalle = (s) => {
    if (role === 'comprador' && s.estado === 'Pendiente') {
      navigate(`/calculadora/${s.id}`);
    } else {
      navigate(`/vendedor/detalle/${s.id}`);
    }
  };

  const tabs = [
    { id: 'todas', label: 'Todas' },
    { id: 'pendiente', label: 'Pendientes de Cotizar', punto: theme.flujoEstados?.pendiente?.dot },
    { id: 'cotizadas', label: 'Cotizadas', punto: theme.flujoEstados?.cotizadas?.dot },
    { id: 'pedidos', label: 'Pedidos', punto: theme.flujoEstados?.pedidos?.dot },
    { id: 'parciales', label: 'Pedidos Parciales', punto: 'bg-sky-500' },
    { id: 'seguimiento', label: 'En seguimiento', punto: 'bg-seguimiento' },
    { id: 'anuladas', label: 'Anuladas', punto: 'bg-rose-500' },
    { id: 'anuladas-parcial', label: 'Con ítems anulados', punto: 'bg-rose-300' },
    { id: 'ventas-perdidas', label: 'Ventas perdidas / rechazos', punto: 'bg-orange-500' }
  ];
  const esTabDecision = tabActual.startsWith('anuladas') || tabActual === 'ventas-perdidas';

  /** Exportar: cuerpo idéntico al anterior (solo movido de lugar). */
  const exportarMovimientosSolicitudes = () => {
    const tabTitulos = {
      todas: 'TODAS LAS SOLICITUDES',
      pendiente: 'SOLICITUDES PENDIENTES',
      cotizadas: 'SOLICITUDES COTIZADAS',
      pedidos: 'PEDIDOS GANADOS',
      parciales: 'PEDIDOS PARCIALES',
      anuladas: 'SOLICITUDES ANULADAS',
      'anuladas-parcial': 'SOLICITUDES CON ÍTEMS ANULADOS',
      'ventas-perdidas': 'VENTAS PERDIDAS Y RECHAZOS'
    };
    const tituloTab = tabTitulos[tabActual] || 'SOLICITUDES';
    const filtrosActivos = [`Pestaña: ${tituloTab}`];
    if (vendedorFilter) filtrosActivos.push(`Vendedor: ${vendedorFilter}`);
    if (clienteFilter && clienteFilter.trim()) filtrosActivos.push(`Cliente: "${clienteFilter.trim()}"`);
    filtrosActivos.push(...textosFiltrosDashboard);
    if (searchTerm.trim()) filtrosActivos.push(`Búsqueda: "${searchTerm.trim()}"`);

    exportarTodosLosMovimientosExcel(
      solicitudesFiltradas,
      ordenesCompra,
      `movimientos_solicitudes_${tabActual}`,
      {
        titulo: `CONTROL DE LOGÍSTICA - ${tituloTab}`,
        periodoLabel: filtrosActivos.join(' | ')
      }
    );
  };

  // Bloqueo estricto para rol vendedor
  if (role === 'vendedor') {
    return <Navigate to="/vendedor" replace />;
  }

  return (
    <>
      <MotivoAnulacionModal movimientos={itemsMotivo} onClose={() => setItemsMotivo([])} />
      <PageContainer className="animate-in fade-in duration-300 space-y-5 pb-12">
      <PageHeader
        onBack={() => navigate('/analisis')}
        backLabel="Volver a Análisis"
        title="Detalle de Solicitudes"
        statusChip={
          <Etiqueta dominio="rol" valor={theme.key}>
            Solicitudes
          </Etiqueta>
        }
        subtitle="Explorador del flujo de estados — RFQs y Pedidos Manuales"
      />

      {/* PESTAÑAS DE ESTADO: pegadas bajo el header (FiltroPestanas sticky); no cuentan como filtro activo */}
      <FiltroPestanas
        sticky
        ariaLabel="Estado de las solicitudes"
        prefijoId="tab-sol-"
        opciones={tabs}
        value={tabActual}
        onChange={(id) => { setTabActual(id); setCurrentPage(1); }}
      />

      {/* BARRA DE FILTROS: chips de contexto, búsqueda, Limpiar, exportar y contador (las pestañas van aparte y no cuentan como filtro) */}
      <BarraFiltros
        busquedaEnBarraMovil
        resultados={solicitudesFiltradas.length}
        encabezado={(vendedorFilter || clienteFilter) ? (
          <ChipsFiltroContexto
            plana
            vendedor={vendedorFilter}
            cliente={clienteFilter}
            onQuitarVendedor={() => { setVendedorFilter(''); setCurrentPage(1); }}
            onQuitarCliente={() => { setClienteFilter(''); setCurrentPage(1); }}
          />
        ) : null}
        busqueda={(
          <FiltroBusqueda
            value={searchTerm}
            onChange={(texto) => { setSearchTerm(texto); setCurrentPage(1); }}
            placeholder="Buscar por correlativo, cliente, vendedor, producto u OC..."
            ariaLabel="Buscar por correlativo, cliente, vendedor, producto u OC"
          />
        )}
        limpiar={<BotonLimpiar activos={searchTerm.trim() ? 1 : 0} onClick={() => { setSearchTerm(''); setCurrentPage(1); }} />}
        acciones={(
          <BotonExportar
            etiqueta="Exportar movimientos"
            titulo="Exportar todos los movimientos de las solicitudes filtradas a Excel"
            onClick={exportarMovimientosSolicitudes}
          />
        )}
        extremo={<ContadorResultados prefijo="Mostrando" total={solicitudesFiltradas.length} singular="solicitud" plural="solicitudes" />}
      />

      {/* AVISO de los filtros del dashboard (Resultado y Seguimiento): solo se pinta si hay alguno activo */}
      <AvisoFiltrosDashboard filtros={textosFiltrosDashboard} onQuitar={() => { quitarFiltrosDashboard(); setCurrentPage(1); }} />

      {/* TABLA DE SOLICITUDES */}
      <div className="flex flex-col gap-3">
        {paginatedSolicitudes.length === 0 ? (
          <div className="surface text-center py-16 text-slate-400 text-xs font-medium rounded-2xl">
            No se encontraron solicitudes con los criterios seleccionados.
          </div>
        ) : (
          <>
            {/* VISTA MÓVIL (Tarjetas) */}
            <div className="md:hidden space-y-3">
              {paginatedSolicitudes.map((s) => {
                const cantItems = s.productos?.length || 0;
                const primerProd = s.productos?.[0]?.desc || '';
                const ocs = obtenerOCs(s);
                const tieneLink = s.linkOC && s.linkOC.startsWith('http');
                const itemsAnulados = obtenerItemsAnulados(s);

                return (
                  <div key={s.id} className="surface p-4 rounded-2xl space-y-3 relative">
                    <div className="flex justify-between items-start">
                      <div className="flex flex-col">
                        <span className="font-mono text-[11px] font-bold text-slate-800">{s.correlativo || 'S/N'}</span>
                        <div className="flex items-center gap-1 mt-1 text-[10px] text-slate-500">
                          <Calendar size={10} />
                          <span>{formatFecha(s.fechaS || s.fechaCreacion)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <div 
                        className="flex items-center gap-2 text-slate-700 cursor-pointer group"
                        onClick={() => s.cliente && navigate(`/analisis/cliente/${encodeURIComponent(s.cliente)}`)}
                      >
                        <Building size={12} className="text-slate-400 shrink-0" />
                        <span className="font-medium text-xs truncate group-hover:text-primary-strong transition-colors">
                          {s.cliente || 'Consumidor Final'}
                        </span>
                      </div>
                      <div 
                        className="flex items-center gap-2 text-slate-600 cursor-pointer group"
                        onClick={() => s.vendedorNombre && navigate(`/analisis/vendedor/${encodeURIComponent(s.vendedorNombre)}`)}
                      >
                        <User size={12} className="text-slate-400 shrink-0" />
                        <span className="font-medium text-[11px] truncate group-hover:text-primary-strong transition-colors">
                          {s.vendedorNombre || 'Sin asignar'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-500">
                        <Package size={12} className="text-slate-400 shrink-0" />
                        <span className="font-mono text-[10px] font-medium" title={primerProd ? primerProd.toUpperCase() : ''}>
                          {cantItems} {cantItems === 1 ? 'ítem' : 'ítems'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <Etiqueta dominio="estadoSolicitud" valor={s.estado || 'Pendiente'} rol={theme.key} />
                        {estadoRecalculadoSiDifiere(s, tabActual) && (
                          <AvisoFila titulo={TITULO_ESTADO_SEGUN_ITEMS}>{textoEstadoSegunItems(estadoRecalculadoSiDifiere(s, tabActual))}</AvisoFila>
                        )}
                        <Etiqueta dominio="faseSeguimiento" valor={obtenerFaseSolicitudCacheada(s)?.fase} />
                      </div>
                    </div>

                    {esTabDecision && (
                      <div className="border-t border-slate-100 pt-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Motivo</p>
                        <button
                          type="button"
                          onClick={() => setItemsMotivo(itemsAnulados)}
                          className="mt-1 inline-flex min-h-7 items-center gap-1 rounded-md border border-slate-200/80 bg-white px-2 font-semibold text-slate-600 shadow-sm transition-all hover:border-slate-300 hover:bg-slate-50 active:translate-y-px active:shadow-inner"
                        >
                          <MessageCircleQuestion size={13} /> Consulta
                          <span className="text-[10px] font-normal">({itemsAnulados.length})</span>
                        </button>
                      </div>
                    )}

                    {ocs.length > 0 || tieneLink ? (
                      <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-1.5 items-center">
                        <span className="text-[10px] text-slate-500 mr-1">OC:</span>
                        {ocs.map((oc, i) => (
                          <Etiqueta key={i} tono="neutral" mono>
                            {oc}
                          </Etiqueta>
                        ))}
                        {tieneLink && (
                          <a
                            href={s.linkOC}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-primary-strong hover:text-nav-accent-hover hover:underline bg-primary-soft px-2 py-0.5 rounded-md"
                          >
                            <LinkIcon size={10} /> Ver archivo
                          </a>
                        )}
                      </div>
                    ) : null}

                    <div className="pt-2 border-t border-slate-100 mt-2">
                      <button 
                        onClick={() => irADetalle(s)} 
                        className="w-full py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80 rounded-xl text-xs font-bold transition-colors shadow-xs inline-flex justify-center items-center gap-1.5"
                      >
                        Ver Detalle <ExternalLink size={12} />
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
                className="overflow-x-auto overflow-y-auto overscroll-contain cursor-grab active:cursor-grabbing select-none h-[52vh] min-h-[380px] max-h-[620px] sm:h-[56vh] lg:h-[60vh]"
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                <table className="min-w-full w-max text-left text-xs">
                  <thead className="sticky top-0 z-10">
                    <tr className="tf-tabla-head">
                      <th className="py-2.5 px-3.5 whitespace-nowrap">Correlativo</th>
                      <th className="py-2.5 px-3.5 whitespace-nowrap">Cliente</th>
                      <th className="py-2.5 px-3.5 whitespace-nowrap">Vendedor</th>
                      <th className="py-2.5 px-3.5 whitespace-nowrap">Fecha</th>
                      <th className="py-2.5 px-3.5 text-center whitespace-nowrap">Ítems</th>
                    {esTabDecision && <th className="py-2.5 px-3.5 whitespace-nowrap">Motivo</th>}
                      <th className="py-2.5 px-3.5 whitespace-nowrap">OC Ref</th>
                      <th className="py-2.5 px-3.5 text-center whitespace-nowrap">Estado</th>
                      <th className="py-2.5 px-3.5 text-center whitespace-nowrap">Resultado</th>
                      <th className="py-2.5 px-3.5 text-center whitespace-nowrap">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {paginatedSolicitudes.map((s) => {
                      const cantItems = s.productos?.length || 0;
                      const primerProd = s.productos?.[0]?.desc || '';
                      const ocs = obtenerOCs(s);
                      const tieneLink = s.linkOC && s.linkOC.startsWith('http');
                      const itemsAnulados = obtenerItemsAnulados(s);

                      return (
                        <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-3.5 whitespace-nowrap">
                            <Etiqueta tono="neutral" tamano="normal" mono>
                              {s.correlativo || 'S/N'}
                            </Etiqueta>
                          </td>
                          <td className="py-2.5 px-3.5 whitespace-nowrap">
                            <div className="flex items-center gap-1.5 text-slate-700">
                              <Building size={12} className="text-slate-400 shrink-0" />
                              <button
                                type="button"
                                onClick={() => s.cliente && navigate(`/analisis/cliente/${encodeURIComponent(s.cliente)}`)}
                                className="font-medium text-slate-800 hover:text-primary-strong transition-colors text-left truncate max-w-[200px] cursor-pointer"
                                title={`Ver historial de ${s.cliente || 'Consumidor Final'}`}
                              >
                                {s.cliente || 'Consumidor Final'}
                              </button>
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 whitespace-nowrap">
                            <div className="flex items-center gap-1.5 text-slate-600">
                              <User size={12} className="text-slate-400 shrink-0" />
                              <button
                                type="button"
                                onClick={() => s.vendedorNombre && navigate(`/analisis/vendedor/${encodeURIComponent(s.vendedorNombre)}`)}
                                className="font-medium text-slate-700 hover:text-primary-strong transition-colors text-left truncate max-w-[150px] cursor-pointer"
                                title={`Ver historial de ${s.vendedorNombre || 'Sin asignar'}`}
                              >
                                {s.vendedorNombre || 'Sin asignar'}
                              </button>
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 text-slate-500 whitespace-nowrap font-mono text-[11px]">
                            <div className="flex items-center gap-1.5">
                              <Calendar size={12} className="text-slate-400" />
                              <span>{formatFecha(s.fechaS || s.fechaCreacion)}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                            <Etiqueta tono="neutral" tamano="normal" mono title={primerProd ? primerProd.toUpperCase() : ''}>
                              <Package size={11} className="text-slate-400" />
                              {cantItems}
                            </Etiqueta>
                          </td>
                          {esTabDecision && (
                            <td className="max-w-[280px] py-2.5 px-3.5 align-top text-xs text-slate-600">
                              <button type="button" onClick={() => setItemsMotivo(itemsAnulados)} className="inline-flex min-h-7 items-center gap-1 rounded-md border border-slate-200/80 bg-white px-2 font-semibold text-slate-600 shadow-sm transition-all hover:border-slate-300 hover:bg-slate-50 active:translate-y-px active:shadow-inner" title="Consultar motivos de anulación">
                                <MessageCircleQuestion size={13} /> Consulta
                                <span className="text-[10px] font-normal">({itemsAnulados.length})</span>
                              </button>
                            </td>
                          )}
                          <td className="py-2.5 px-3.5 whitespace-nowrap">
                            {ocs.length > 0 ? (
                              <div className="flex flex-wrap gap-1 items-center">
                                {ocs.map((oc, i) => (
                                  <Etiqueta key={i} tono="neutral" tamano="normal" mono>
                                    {oc}
                                  </Etiqueta>
                                ))}
                                {tieneLink && (
                                  <a
                                    href={s.linkOC}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-primary-strong hover:text-nav-accent-hover hover:underline bg-primary-soft px-2 py-0.5 rounded-md"
                                    title="Ver archivo de OC"
                                  >
                                    <LinkIcon size={11} />
                                  </a>
                                )}
                              </div>
                            ) : tieneLink ? (
                              <a
                                href={s.linkOC}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-primary-strong hover:text-nav-accent-hover hover:underline bg-primary-soft px-2 py-0.5 rounded-md"
                              >
                                <LinkIcon size={11} /> Ver OC
                              </a>
                            ) : (
                              <span className="text-slate-300 text-[11px]">---</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                            <div className="flex flex-col items-center gap-1">
                              <Etiqueta dominio="estadoSolicitud" valor={s.estado || 'Pendiente'} rol={theme.key} />
                              {estadoRecalculadoSiDifiere(s, tabActual) && (
                                <AvisoFila titulo={TITULO_ESTADO_SEGUN_ITEMS}>{textoEstadoSegunItems(estadoRecalculadoSiDifiere(s, tabActual))}</AvisoFila>
                              )}
                              <Etiqueta dominio="faseSeguimiento" valor={obtenerFaseSolicitudCacheada(s)?.fase} />
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                            <div className="flex flex-col items-center gap-1">
                              <Etiqueta dominio="resultado" valor={claveResultadoSolicitud(resultadoSolicitud(s).resultado)} />
                              {s.estado !== 'Anulado' && s.productos?.some(p => p.estadoItem === 'Anulado') && (
                                <AvisoFila icono={Ban}>ítems anulados</AvisoFila>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => irADetalle(s)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-800 hover:text-white text-slate-600 font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Ver <ExternalLink size={11} />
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
      </div>

      <TablePagination
        page={safeCurrentPage}
        totalPages={totalPages}
        totalItems={solicitudesOrdenadas.length}
        noun="solicitudes"
        onPageChange={setCurrentPage}
      />
      </PageContainer>
    </>
  );
};

export default DetalleSolicitudesAnalisis;
