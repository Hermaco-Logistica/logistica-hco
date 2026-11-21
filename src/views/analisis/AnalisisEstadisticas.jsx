import React, { useState, useEffect, useMemo, useRef, useCallback, useDeferredValue } from 'react';
import { pluralizar } from '../../utils/pluralizar';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { BarraFiltros, BotonExportar, BotonLimpiar, ContadorResultados, FiltroBusqueda, FiltroSegmentado, FiltroSelect, ModalRango } from '../../components/filtros';
import { AnalisisEstadisticasMobile } from './AnalisisEstadisticasMobile';
import { EtiquetaFechasRango } from './components/EtiquetaFechasRango';
import { OPCIONES_PERIODO } from './opcionesPeriodo';
import { useNavigate, Navigate } from 'react-router-dom';
import { 
  TrendingUp, 
  Package, 
  CheckCircle2, 
  Clock, 
  DollarSign, 
  Users, 
  Truck, 
  ArrowUpRight,
  ChevronRight,
  Layers,
  Zap,
  AlertCircle,
  Info,
  Ban
} from 'lucide-react';
import { exportarTodosLosMovimientosExcel } from '../../utils/exportarExcel';
import { normalizarBusqueda } from '../../utils/normalizers';
import { getRoleTheme, formatearTiempoRespuesta, formatearTiempoCierre } from './theme';
import { contarPerdidas, decisionPerdidaItem, textoItemsEnSolicitudes } from './utils/perdidasPorItem';
import { compararProductos, describirConversion, formatearConversion, resumirProductos } from './utils/resumenProductos';
import { describirConversionKpi, subtextoItemsCerrados } from './utils/textosConversion';
import { ESTADO_FINAL, estadoFinalItem } from '../../utils/estadoFinalItem';
import {
  camposConversionEntidad, claveCliente, claveVendedor, describirConversionEntidad, nombreCliente, nombreVendedor, resumirEntidades, TITULO_CONVERSION
} from './utils/resumenEntidades';
import { segmentosDeVolumen, volumenPorEstado } from './utils/segmentosVolumen';
import { esRespondidaCompleta } from './utils/respondidoPorCompras';
import { DESCRIPCION_EN_SEGUIMIENTO, TITULO_EN_SEGUIMIENTO } from './utils/textosSeguimiento';
import { BarraApilada } from '../../components/BarraApilada';
import {
  getHoyElSalvador,
  getAnioActualElSalvador,
  parseInicioDiaElSalvador,
  parseFinDiaElSalvador,
  validarRangoFechas,
  cargarFiltroPeriodoStorage,
  guardarFiltroPeriodoStorage,
  PERIODO_POR_DEFECTO
} from '../../utils/dateValidation';

import { useSessionState } from '../../hooks/usePersistedState';
import { clasificarSolicitud, etiquetaResultadoSolicitud, RESULTADOS_SOLICITUD } from '../../utils/clasificarSolicitud';
import { MetricasRotativas } from './components/MetricasRotativas';
import { FASES_SEGUIMIENTO, obtenerFaseSolicitudCacheada, calcularMontoItemsSeguimiento } from '../../utils/faseSeguimiento';
import { Etiqueta } from '../../components/Etiqueta';

export const AnalisisEstadisticas = ({ role, solicitudes = [], ordenesCompra = [] }) => {
  const navigate = useNavigate();
  const theme = useMemo(() => getRoleTheme(role), [role]);

  // Cargar última selección guardada en sessionStorage (o default 30d)
  const [filtroPeriodoInicial] = useState(() => cargarFiltroPeriodoStorage());
  const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 1024);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [periodo, setPeriodo] = useState(filtroPeriodoInicial.periodo);
  const [fechaInicio, setFechaInicio] = useState(filtroPeriodoInicial.fechaInicio);
  const [fechaFin, setFechaFin] = useState(filtroPeriodoInicial.fechaFin);
  const [anioHistorico, setAnioHistorico] = useState(() => filtroPeriodoInicial.anioHistorico || getAnioActualElSalvador());
  const [vendedorFilter, setVendedorFilter] = useSessionState('analisis_vendedor_filter', '');
  const [clienteSearch, setClienteSearch] = useSessionState('analisis_cliente_search', '');
  const [resultadoFilter, setResultadoFilter] = useSessionState('analisis_resultado_filter', '');
  const [seguimientoFilter, setSeguimientoFilter] = useSessionState('analisis_seguimiento_filter', '');
  const [ordenarProductosPor, setOrdenarProductosPor] = useSessionState('analisis_top_prod_orden', 'veces'); // 'veces' | 'ganadas' | 'unidades' | 'anulaciones' | 'ventasPerdidas' | 'rechazos'
  const [pageVendedores, setPageVendedores] = useState(1);
  const [rangoAbierto, setRangoAbierto] = useState(false);
  const itemsPerPageVendedores = 5;

  // Persistir última selección de período/rango en sessionStorage
  useEffect(() => {
    guardarFiltroPeriodoStorage({ periodo, fechaInicio, fechaFin, anioHistorico });
  }, [periodo, fechaInicio, fechaFin, anioHistorico]);

  const hoyElSalvador = useMemo(() => getHoyElSalvador(), []);
  const anioActualSV = useMemo(() => getAnioActualElSalvador(), []);
  const rangoEsteMesSV = useMemo(() => {
    const hoy = getHoyElSalvador();
    const [yStr, mStr] = hoy.split('-');
    const y = parseInt(yStr, 10);
    const m = parseInt(mStr, 10);
    const sigY = m === 12 ? y + 1 : y;
    const sigM = m === 12 ? 1 : m + 1;
    const inicio = new Date(`${yStr}-${mStr}-01T00:00:00-06:00`);
    const fin = new Date(`${sigY}-${String(sigM).padStart(2, '0')}-01T00:00:00-06:00`);
    const nombresMeses = [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
    ];
    const nombreMes = nombresMeses[m - 1] || '';
    return { inicio, fin, label: `${nombreMes} ${y}` };
  }, []);

  // Validación en frontend de fechas (imposibles, futuras, incoherencias)
  const validacionRango = useMemo(() => {
    if (periodo !== 'custom') {
      return { esValido: true, errorInicio: null, errorFin: null, errorGeneral: null };
    }
    return validarRangoFechas(fechaInicio, fechaFin);
  }, [periodo, fechaInicio, fechaFin]);

  const puedeVerLogistica = role === 'comprador' || role === 'administrador';

  // Scroll horizontal y vertical por arrastre para la card de Rendimiento por Vendedor
  const scrollVendedoresRef = useRef(null);
  const isDraggingVendedoresRef = useRef(false);
  const dragStartXVendRef = useRef(0);
  const dragStartScrollLeftVendRef = useRef(0);

  const handleDragStartVend = useCallback((e) => {
    const el = scrollVendedoresRef.current;
    if (!el) return;
    isDraggingVendedoresRef.current = true;
    dragStartXVendRef.current = e.pageX - el.offsetLeft;
    dragStartScrollLeftVendRef.current = el.scrollLeft;
  }, []);

  const handleDragEndVend = useCallback(() => {
    isDraggingVendedoresRef.current = false;
  }, []);

  const handleDragMoveVend = useCallback((e) => {
    const el = scrollVendedoresRef.current;
    if (!isDraggingVendedoresRef.current || !el) return;
    e.preventDefault();
    const x = e.pageX - el.offsetLeft;
    const walk = x - dragStartXVendRef.current;
    el.scrollLeft = dragStartScrollLeftVendRef.current - walk;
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

  // Lista de vendedores únicos para el selector
  const vendedoresDisponibles = useMemo(() => {
    return Array.from(new Set(solicitudes.map(s => s.vendedorNombre).filter(Boolean))).sort();
  }, [solicitudes]);

  // Años disponibles en los datos (para el selector de "Histórico por año")
  const aniosDisponibles = useMemo(() => {
    const years = new Set();
    solicitudes.forEach(s => {
      const fecha = parseDate(s.fechaS || s.fechaCreacion);
      if (fecha) years.add(fecha.getFullYear());
    });
    return [...years].sort((a, b) => b - a); // descendente: año más reciente primero
  }, [solicitudes]);

  // Filtrado de solicitudes según período, vendedor y cliente
  const solicitudesFiltradas = useMemo(() => {
    const ahora = new Date();

    return solicitudes.filter((s) => {
      // Filtro por fecha de solicitud (fechaS o fechaCreacion)
      const fecha = parseDate(s.fechaS || s.fechaCreacion);
      if (fecha) {
        if (periodo === 'custom') {
          // Si hay incoherencia entre fechas (Desde > Hasta), no aplicar filtro hasta corregirlo
          if (!validacionRango.esValido && validacionRango.errorGeneral && fechaInicio && fechaFin && fechaInicio > fechaFin) {
            return true;
          }
          if (fechaInicio && !validacionRango.errorInicio) {
            const dInicio = parseInicioDiaElSalvador(fechaInicio);
            if (dInicio && fecha < dInicio) return false;
          }
          if (fechaFin && !validacionRango.errorFin) {
            const dFin = parseFinDiaElSalvador(fechaFin);
            if (dFin && fecha > dFin) return false;
          }
        } else if (periodo === 'historico') {
          // Histórico por año: si hay un año específico seleccionado, filtrar por él
          if (anioHistorico !== 'todos') {
            if (fecha.getFullYear() !== anioHistorico) return false;
          }
          // Si anioHistorico === 'todos', no aplicar filtro de fecha (todo el historial)
        } else if (periodo !== 'all') {
          // Períodos relativos (7d, 30d, 90d, this_month, this_year)
          const diffDias = (ahora.getTime() - fecha.getTime()) / (1000 * 3600 * 24);
          if (periodo === '7d' && diffDias > 7) return false;
          if (periodo === '30d' && diffDias > 30) return false;
          if (periodo === '90d' && diffDias > 90) return false;
          if (periodo === 'this_month' && (fecha < rangoEsteMesSV.inicio || fecha >= rangoEsteMesSV.fin)) return false;
          if (periodo === 'this_year' && fecha.getFullYear() !== anioActualSV) return false;
        }
      }

      // Filtro por vendedor
      if (vendedorFilter && s.vendedorNombre !== vendedorFilter) return false;

      // Filtro por búsqueda de cliente
      if (clienteSearch) {
        const term = normalizarBusqueda(clienteSearch);
        if (!normalizarBusqueda(s.cliente || '').includes(term)) return false;
      }

      if (resultadoFilter) {
        const resultado = s.resultado || clasificarSolicitud(s.productos, s.estado).resultado;
        if (resultado !== resultadoFilter) return false;
      }

      if (seguimientoFilter) {
        const fase = obtenerFaseSolicitudCacheada(s);
        if (seguimientoFilter === 'todas') return Boolean(fase);
        if (fase?.fase !== seguimientoFilter) return false;
      }

      return true;
    });
  }, [solicitudes, periodo, fechaInicio, fechaFin, anioHistorico, vendedorFilter, clienteSearch, resultadoFilter, seguimientoFilter, validacionRango, anioActualSV, rangoEsteMesSV]);

  // Métricas consolidadas sobre solicitudesFiltradas (reactivas a período, vendedor y cliente)
  const metricasBase = useMemo(() => {
    const total = solicitudesFiltradas.length;
    let pendientes = 0;
    let cotizadas = 0;
    let cotizadasParcial = 0;
    let respondidasCompletas = 0; // reparto de "Respondido por Compras" por estado final de cada ítem (esRespondidaCompleta)
    let respondidasParciales = 0;
    let pedidos = 0;
    let pedidosParcial = 0;
    let pedidosConAnulaciones = 0;
    let cotizadasConAnulaciones = 0;
    let anuladas = 0;
    let anuladasParcial = 0; // solicitudes con al menos un ítem anulado pero que no están totalmente anuladas
    let montoCotizadoTotal = 0;
    let montoPedidoTotal = 0;
    let totalDiasRespuesta = 0;
    let rfqConTiempoRespuesta = 0;
    let totalDiasCierre = 0;
    let pedidosConTiempoCierre = 0;
    let ventasPerdidasSolicitudes = 0; // solicitudes con al menos un ítem en venta perdida
    let solicitudesConPerdida = 0; // solicitudes con al menos un ítem en venta perdida o rechazo (F8d: regla única, estadoFinalItem)
    let totalDiasVentaPerdida = 0;
    let itemsConTiempoVentaPerdida = 0;
    solicitudesFiltradas.forEach((s) => {
      const clasificacion = clasificarSolicitud(s.productos, s.estado);
      const estado = clasificacion.estado;
      const resultado = s.resultado || clasificacion.resultado;
      const perdidas = contarPerdidas(s);
      if (perdidas.ventasPerdidas > 0) ventasPerdidasSolicitudes++;
      if (perdidas.ventasPerdidas + perdidas.rechazos > 0) solicitudesConPerdida++;
      if (estado === 'Pendiente') pendientes++;
      else if (estado === 'Cotizado') cotizadas++;
      else if (estado === 'Cotizado Parcial') cotizadasParcial++;
      else if (estado === 'Pedido') {
        pedidos++;
        if (resultado === RESULTADOS_SOLICITUD.CERRADO_CON_ANULACIONES) pedidosConAnulaciones++;
      }
      else if (estado === 'Pedido Parcial') pedidosParcial++;
      else if (estado === 'Anulado') anuladas++;

      if (estado === 'Cotizado' || estado === 'Cotizado Parcial') {
        if (esRespondidaCompleta(s)) respondidasCompletas++;
        else respondidasParciales++;
      }

      if ((estado === 'Cotizado' || estado === 'Cotizado Parcial') && clasificacion.tieneAnulaciones) {
        cotizadasConAnulaciones++;
      }

      // Detectar solicitudes con ítems anulados individualmente (parcialmente anuladas)
      if (estado !== 'Anulado' && Array.isArray(s.productos)) {
        const tieneItemAnulado = s.productos.some(p => p.estadoItem === 'Anulado');
        if (tieneItemAnulado) anuladasParcial++;
      }

      if (Array.isArray(s.productos)) {
        s.productos.forEach((p) => {
          if (p.estadoItem === 'Anulado') return; // Ignorar ítems anulados en los montos

          const cant = Number(p.cant || 1);
          const fob = Number(p.fob || 0);
          let unitario = Number(p.precioUnitario || p.precio || 0);
          if (!unitario && p.subtotal && cant > 0) {
            unitario = Number(p.subtotal) / cant;
          }
          if (!unitario && fob > 0) {
            unitario = fob;
          }

          if (unitario > 0) {
            montoCotizadoTotal += unitario * cant;
          }

          // "en pedidos": solo los ítems cuyo estado final es Ganado (pedido confirmado), la misma regla de los Directorios y los Historiales (F8d). No suman
          // un ítem de venta perdida, rechazado o cancelado dentro de un Pedido guardado, ni un pedido aprobado sin notificar. La fórmula de precio no cambia.
          if (estadoFinalItem(s, p) === ESTADO_FINAL.GANADO && unitario > 0) {
            montoPedidoTotal += unitario * cant;
          }

          // "Reporte VP": solo los ítems de venta perdida con la regla única (`estadoFinalItem`), los mismos de "Ítems en venta perdida" (F8d, commit 9b).
          if (decisionPerdidaItem(s, p) === 'Venta Perdida') {
            const fechaCotizacionItem = parseDate(p.fechaCotizacion || s.fechaCotizacion || s.fechaRespuesta);
            const fechaVentaPerdida = parseDate(
              p.fechaVentaPerdida ||
              p.motivoVentaPerdida?.fecha ||
              s.fechaVentaPerdida ||
              s.motivoVentaPerdida?.fecha
            );
            if (fechaCotizacionItem && fechaVentaPerdida && fechaVentaPerdida >= fechaCotizacionItem) {
              totalDiasVentaPerdida += (fechaVentaPerdida.getTime() - fechaCotizacionItem.getTime()) / (1000 * 3600 * 24);
              itemsConTiempoVentaPerdida++;
            }
          }
        });
      }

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
        totalDiasRespuesta += diasResp;
        rfqConTiempoRespuesta++;
      }

      // 2. Métrica del Vendedor: Tiempo de cierre (Cotización confirmada -> Pedido)
      const fPedido = parseDate(
        s.fechaPedido || s.fechaOC || s.fechaOrdenCompra ||
        (Array.isArray(s.productos) ? (s.productos.find(p => p.fechaPedido || p.fechaOC)?.fechaPedido || s.productos.find(p => p.fechaPedido || p.fechaOC)?.fechaOC) : null)
      );
      if (fCot && fPedido && fPedido >= fCot) {
        const diasCierre = (fPedido.getTime() - fCot.getTime()) / (1000 * 3600 * 24);
        totalDiasCierre += diasCierre;
        pedidosConTiempoCierre++;
      }
    });

    // Conversión e Incidencia comercial por ítems (F8d): el estado final de cada ítem (`estadoFinalItem`, a través de `resumirEntidades`) decide qué es ganado,
    // venta perdida, rechazo, anulado o abierto; cerrados = ganados + ventas perdidas + rechazos + anulados. Sin cerrados no hay porcentaje (`null`, "—").
    const resumenItems = resumirEntidades(solicitudesFiltradas, () => 'todas')[0];
    const itemsGanados = resumenItems?.ganadas ?? 0;
    const itemsCerrados = resumenItems?.cerrados ?? 0;
    const itemsAbiertos = resumenItems?.abiertos ?? 0;
    const itemsVentaPerdida = resumenItems?.ventasPerdidas ?? 0;
    // Ventas perdidas y rechazos en ítems: la misma fuente (`resumenItems`) para la fila del flujo, el KPI rotativo, la incidencia y la pestaña de la lista
    const ventasPerdidas = itemsVentaPerdida;
    const rechazos = resumenItems?.rechazos ?? 0;
    const tasaConversion = itemsCerrados > 0 ? ((itemsGanados / itemsCerrados) * 100).toFixed(1) : null;

    const tiempoRespuestaDiasRaw = rfqConTiempoRespuesta > 0 
      ? (totalDiasRespuesta / rfqConTiempoRespuesta)
      : null;
    const tiempoRespuestaInfo = formatearTiempoRespuesta(tiempoRespuestaDiasRaw);

    const tiempoCierreDiasRaw = pedidosConTiempoCierre > 0 
      ? (totalDiasCierre / pedidosConTiempoCierre)
      : null;
    const tiempoCierreInfo = formatearTiempoCierre(tiempoCierreDiasRaw);
    const tiempoVentaPerdidaInfo = formatearTiempoRespuesta(
      itemsConTiempoVentaPerdida > 0 ? totalDiasVentaPerdida / itemsConTiempoVentaPerdida : null
    );
    const tasaVentaPerdida = itemsCerrados > 0 ? ((itemsVentaPerdida / itemsCerrados) * 100).toFixed(1) : null;

    return {
      total,
      pendientes,
      anuladas,
      anuladasParcial,
      ventasPerdidas,
      rechazos,
      ventasPerdidasSolicitudes,
      solicitudesConPerdida,
      tasaVentaPerdida,
      cotizadas: cotizadas + cotizadasParcial,
      cotizadasCompletas: cotizadas,
      cotizadasParciales: cotizadasParcial,
      respondidasCompletas,
      respondidasParciales,
      pedidos,
      pedidosCompletos: pedidos - pedidosConAnulaciones,
      pedidosParciales: pedidosParcial,
      pedidosConAnulaciones,
      cotizadasConAnulaciones,
      tasaConversion,
      itemsGanados,
      itemsCerrados,
      itemsAbiertos,
      itemsVentaPerdida,
      montoCotizadoTotal,
      montoPedidoTotal,
      tiempoPromedioDias: tiempoCierreInfo.valor,
      tiempoCierreInfo,
      tiempoRespuestaInfo,
      tiempoVentaPerdidaInfo
    };
  }, [solicitudesFiltradas]);

  // Seguimiento de cliente (revisión / prórroga): se calcula después del primer pintado y solo para las
  // solicitudes ya filtradas; la fase por solicitud queda en caché (obtenerFaseSolicitudCacheada).
  const solicitudesFiltradasDiferidas = useDeferredValue(solicitudesFiltradas);
  const enSeguimiento = useMemo(() => {
    const resumen = { solicitudes: 0, items: 0, monto: 0, porFase: {} };
    solicitudesFiltradasDiferidas.forEach((s) => {
      const fase = obtenerFaseSolicitudCacheada(s);
      if (!fase) return;
      resumen.solicitudes++;
      resumen.items += fase.indicesEnSeguimiento.length;
      resumen.monto += calcularMontoItemsSeguimiento(s, fase.indicesEnSeguimiento);
      resumen.porFase[fase.fase] = (resumen.porFase[fase.fase] || 0) + 1;
    });
    return resumen;
  }, [solicitudesFiltradasDiferidas]);
  const metricas = useMemo(() => ({ ...metricasBase, enSeguimiento }), [metricasBase, enSeguimiento]);

  // Cálculo único por producto con el estado final de cada ítem (el mismo del Directorio de productos); la clave de orden no cambia:
  // "ganadas" es un alias de "pedidos" y una clave desconocida (por ejemplo una guardada en la sesión) cae en "veces".
  const topProductos = useMemo(() => resumirProductos(solicitudesFiltradas)
    .map((r) => ({ ...r, marca: r.marcas[0] || '', unidadesPorEstado: volumenPorEstado(r) }))
    .sort(compararProductos(ordenarProductosPor))
    .slice(0, 5), [solicitudesFiltradas, ordenarProductosPor]);

  // Tabla Vendedores: la conversión y las solicitudes ganadas salen de `resumirEntidades` (la misma regla de los Directorios, F8d); el vendedor se agrupa por
  // nombre normalizado, como el Directorio de Vendedores y el Historial. "Total", "Cotizadas" (con Comprado) y "Pedidos" siguen contando el estado guardado.
  const statsVendedores = useMemo(() => {
    const resumenes = new Map(resumirEntidades(solicitudesFiltradas, claveVendedor).map((r) => [r.clave, r]));
    const map = {};
    solicitudesFiltradas.forEach((s) => {
      const nombre = nombreVendedor(s);
      const clave = claveVendedor(s);
      if (!map[clave]) {
        map[clave] = { clave, nombre, total: 0, cotizadas: 0, pedidos: 0, pedidosParciales: 0, ...camposConversionEntidad(resumenes.get(clave)) };
      } else if (nombre.length > map[clave].nombre.length) {
        map[clave].nombre = nombre; // el nombre más largo, como el Historial
      }
      map[clave].total++;
      if (['Cotizado', 'Cotizado Parcial', 'Pedido', 'Pedido Parcial', 'Comprado'].includes(s.estado)) {
        map[clave].cotizadas++;
      }
      if (s.estado === 'Pedido' || s.estado === 'Comprado') {
        map[clave].pedidos++;
      } else if (s.estado === 'Pedido Parcial') {
        map[clave].pedidosParciales = (map[clave].pedidosParciales || 0) + 1;
      }
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [solicitudesFiltradas]);

  const totalPagesVendedores = Math.max(1, Math.ceil(statsVendedores.length / itemsPerPageVendedores));
  const safePageVendedores = Math.min(pageVendedores, totalPagesVendedores);
  const paginatedVendedores = statsVendedores.slice((safePageVendedores - 1) * itemsPerPageVendedores, safePageVendedores * itemsPerPageVendedores);

  // Top Clientes: la conversión sale de `resumirEntidades` (ítems ganados ÷ cerrados, como el Directorio de Clientes); el cliente se agrupa por nombre
  // normalizado y un cliente en blanco es "Consumidor Final". "total" y "pedidos" (estado guardado, para la barra) siguen igual.
  const topClientes = useMemo(() => {
    const resumenes = new Map(resumirEntidades(solicitudesFiltradas, claveCliente).map((r) => [r.clave, r]));
    const map = {};
    solicitudesFiltradas.forEach((s) => {
      const cli = nombreCliente(s);
      const clave = claveCliente(s);
      if (!map[clave]) {
        map[clave] = { clave, cliente: cli, total: 0, pedidos: 0, pedidosParciales: 0, ...camposConversionEntidad(resumenes.get(clave)) };
      } else if (cli.length > map[clave].cliente.length) {
        map[clave].cliente = cli; // el nombre más largo, como el Directorio de Clientes
      }
      map[clave].total++;
      if (s.estado === 'Pedido' || s.estado === 'Comprado') {
        map[clave].pedidos++;
      } else if (s.estado === 'Pedido Parcial') {
        map[clave].pedidosParciales = (map[clave].pedidosParciales || 0) + 1;
      }
    });
    let list = Object.values(map).sort((a, b) => b.total - a.total);
    if (clienteSearch) {
      const term = normalizarBusqueda(clienteSearch);
      list = list.filter(c => normalizarBusqueda(c.cliente).includes(term));
    }
    return list.slice(0, 5);
  }, [solicitudesFiltradas, clienteSearch]);

  // Resumen de órdenes de compra
  const statsLogistica = useMemo(() => {
    const ahora = new Date();

    const ordenesFiltradas = ordenesCompra.filter((oc) => {
      const fecha = parseDate(oc.fechaCreacion);
      if (!fecha) return true; // Si no tiene fecha, mantener visible

      if (periodo === 'custom') {
        if (!validacionRango.esValido && validacionRango.errorGeneral && fechaInicio && fechaFin && fechaInicio > fechaFin) {
          return true;
        }
        if (fechaInicio && !validacionRango.errorInicio) {
          const dInicio = parseInicioDiaElSalvador(fechaInicio);
          if (dInicio && fecha < dInicio) return false;
        }
        if (fechaFin && !validacionRango.errorFin) {
          const dFin = parseFinDiaElSalvador(fechaFin);
          if (dFin && fecha > dFin) return false;
        }
        return true;
      }

      if (periodo === 'historico') {
        if (anioHistorico !== 'todos') {
          if (fecha.getFullYear() !== anioHistorico) return false;
        }
        return true;
      }

      if (periodo !== 'all') {
        const diffDias = (ahora.getTime() - fecha.getTime()) / (1000 * 3600 * 24);
        if (periodo === '7d' && diffDias > 7) return false;
        if (periodo === '30d' && diffDias > 30) return false;
        if (periodo === '90d' && diffDias > 90) return false;
        if (periodo === 'this_month' && (fecha < rangoEsteMesSV.inicio || fecha >= rangoEsteMesSV.fin)) return false;
        if (periodo === 'this_year' && fecha.getFullYear() !== anioActualSV) return false;
      }

      return true;
    });

    const total = ordenesFiltradas.length;
    let enTransito = 0;
    let enAduana = 0;
    let entregadas = 0;
    let pendientes = 0;

    ordenesFiltradas.forEach((oc) => {
      const est = (oc.estado || '').toLowerCase();
      if (est.includes('transito') || est.includes('tránsito') || est.includes('en camino') || est.includes('shipped')) {
        enTransito++;
      } else if (est.includes('aduana') || est.includes('customs') || est.includes('despacho')) {
        enAduana++;
      } else if (est.includes('entregad') || est.includes('delivered') || est.includes('recibido') || est.includes('completo')) {
        entregadas++;
      } else {
        pendientes++;
      }
    });

    return { total, enTransito, enAduana, entregadas, pendientes };
  }, [ordenesCompra, periodo, fechaInicio, fechaFin, anioHistorico, validacionRango, anioActualSV, rangoEsteMesSV]);

  const formatearDinero = (val) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(val || 0);
  };


  const limpiarFiltros = () => {
    setVendedorFilter('');
    setClienteSearch('');
    setResultadoFilter('');
    setSeguimientoFilter('');
    setFechaInicio(''); 
    setFechaFin(''); 
    setPageVendedores(1);
    // Desde Rango (que sin fechas quedaría vacío) vuelve al período por defecto; con cualquier otro período no cambia: es el alcance de la pantalla.
    const periodoNuevo = periodo === 'custom' ? PERIODO_POR_DEFECTO : periodo;
    if (periodoNuevo !== periodo) setPeriodo(periodoNuevo);
    guardarFiltroPeriodoStorage({ periodo: periodoNuevo, fechaInicio: '', fechaFin: '' });
  };

  const exportarMovimientos = () => {
    const fmtSV = (strDate) => {
      if (!strDate) return '';
      try {
        const parts = strDate.split('-');
        if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
        return strDate;
      } catch {
        return strDate;
      }
    };

    let periodoDesc = 'Todos los registros';
    if (periodo === '7d') periodoDesc = 'Últimos 7 días';
    else if (periodo === '30d') periodoDesc = 'Últimos 30 días';
    else if (periodo === 'this_month') periodoDesc = `Este Mes (${rangoEsteMesSV.label})`;
    else if (periodo === '90d') periodoDesc = 'Últimos 90 días';
    else if (periodo === 'this_year') periodoDesc = `Año actual (${anioActualSV})`;
    else if (periodo === 'historico') {
      periodoDesc = anioHistorico === 'todos' ? 'Todo el histórico' : `Año histórico ${anioHistorico}`;
    } else if (periodo === 'custom') {
      const dIni = fmtSV(fechaInicio) || 'Inicio';
      const dFin = fmtSV(fechaFin) || 'Fin';
      periodoDesc = `Rango personalizado: ${dIni} al ${dFin}`;
    }

    const filtrosActivos = [periodoDesc];
    if (vendedorFilter) filtrosActivos.push(`Vendedor: ${vendedorFilter}`);
    if (clienteSearch && clienteSearch.trim()) filtrosActivos.push(`Cliente: "${clienteSearch.trim()}"`);
    if (resultadoFilter) filtrosActivos.push(`Resultado: ${etiquetaResultadoSolicitud(resultadoFilter)}`);
    const labelCompleto = filtrosActivos.join(' | ');

    const fileSlug = periodo === 'custom'
      ? `rango_${fechaInicio || 'inicio'}_${fechaFin || 'fin'}`
      : (periodo === 'historico' ? `historico_${anioHistorico}` : periodo);

    exportarTodosLosMovimientosExcel(
      solicitudesFiltradas,
      ordenesCompra,
      `movimientos_logistica_${fileSlug}`,
      {
        titulo: 'CONTROL DE LOGÍSTICA - REPORTE COMPLETO DE MOVIMIENTOS',
        periodoLabel: labelCompleto
      }
    );
  };

  // Barra de filtros única (escritorio y móvil): en móvil la búsqueda queda en la tarjeta y el resto va en la hoja inferior.
  // "Filtros (N)" cuenta lo que hay en la hoja (sin la búsqueda); "Limpiar (N)" cuenta todo.
  // Las fechas del rango ya no viven en la hoja (en móvil se eligen en el modal; en escritorio van en línea en la barra): no cuentan en "Filtros (N)"
  // pero sí en Limpiar, que las vacía.
  const conteoFiltrosHoja = [vendedorFilter, resultadoFilter, seguimientoFilter].filter(Boolean).length;
  const conteoLimpiar = conteoFiltrosHoja + (periodo === 'custom' && (fechaInicio || fechaFin) ? 1 : 0) + (clienteSearch ? 1 : 0);

  const renderBarra = () => {
    const hayAlertas = (periodo === 'custom' && !validacionRango.esValido) || (periodo === 'historico' && anioHistorico === 'todos');
    return (
      <BarraFiltros
        busquedaEnBarraMovil
        filtrosActivos={conteoFiltrosHoja}
        resultados={solicitudesFiltradas.length}
        encabezado={hayAlertas ? (
          <>
            {periodo === 'custom' && !validacionRango.esValido && (
              <div className="flex items-center gap-1.5 text-[11px] text-rose-600 bg-rose-50 border border-rose-200/80 px-2.5 py-1 rounded-lg font-medium animate-in fade-in">
                <AlertCircle size={13} className="shrink-0 text-rose-500" />
                <span>{validacionRango.errorGeneral}</span>
              </div>
            )}
            {periodo === 'historico' && anioHistorico === 'todos' && (
              <div className="flex items-center gap-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200/80 px-2.5 py-1 rounded-lg font-medium animate-in fade-in">
                <AlertCircle size={13} className="shrink-0 text-amber-500" />
                <span>Puede ser lento con muchos años de datos</span>
              </div>
            )}
          </>
        ) : null}
        busqueda={(
          <FiltroBusqueda
            value={clienteSearch}
            onChange={(texto) => { setClienteSearch(texto); setPageVendedores(1); }}
            placeholder="Filtrar por cliente…"
            ariaLabel="Filtrar por cliente"
          />
        )}
        filtros={(
          <>
            {periodo === 'historico' && (
              <FiltroSelect
                sinTodos
                value={String(anioHistorico)}
                onChange={(valor) => { setAnioHistorico(valor === 'todos' ? 'todos' : parseInt(valor, 10)); setPageVendedores(1); }}
                opciones={[...aniosDisponibles.map((anio) => ({ value: String(anio), label: String(anio) })), { value: 'todos', label: 'Todo el historial' }]}
                prefijo="Año:"
                etiqueta="Año"
                ariaLabel="Año del histórico"
              />
            )}
            {role !== 'vendedor' && (
              <FiltroSelect
                value={vendedorFilter}
                onChange={(valor) => { setVendedorFilter(valor); setPageVendedores(1); }}
                opciones={vendedoresDisponibles}
                prefijo="Vendedor:"
                etiquetaTodos={`Todos (${vendedoresDisponibles.length})`}
                ariaLabel="Filtrar por vendedor"
              />
            )}
            <FiltroSelect
              value={resultadoFilter}
              onChange={(valor) => { setResultadoFilter(valor); setPageVendedores(1); }}
              opciones={Object.values(RESULTADOS_SOLICITUD).map((resultado) => ({ value: resultado, label: etiquetaResultadoSolicitud(resultado) }))}
              prefijo="Resultado:"
              peso={1.4}
              ariaLabel="Filtrar por resultado"
            />
            <FiltroSelect
              value={seguimientoFilter}
              onChange={(valor) => { setSeguimientoFilter(valor); setPageVendedores(1); }}
              opciones={[{ value: 'todas', label: 'En seguimiento (todas)' }, ...Object.entries(FASES_SEGUIMIENTO).map(([fase, datos]) => ({ value: fase, label: datos.etiqueta }))]}
              prefijo="Seguimiento:"
              etiquetaTodos="Todo"
              ariaLabel="Filtrar por seguimiento de cliente"
            />
          </>
        )}
        limpiar={<BotonLimpiar activos={conteoLimpiar} onClick={limpiarFiltros} />}
        acciones={<BotonExportar onClick={exportarMovimientos} etiqueta="Exportar Excel" titulo="Exportar todos los movimientos a Excel" />}
        extremo={<ContadorResultados total={solicitudesFiltradas.length} singular="solicitud" plural="solicitudes" />}
      />
    );
  };

  // "Rango" abre el modal de fechas (el mismo en móvil y en escritorio) y no cambia el período hasta Aplicar; también si Rango ya estaba activo:
  // se reabre con sus fechas. El resto de períodos cambian al elegirlos.
  const elegirPeriodo = (valor) => {
    if (valor === 'custom') setRangoAbierto(true);
    else setPeriodo(valor);
  };
  const aplicarRango = ({ desde, hasta }) => {
    setFechaInicio(desde);
    setFechaFin(hasta);
    setPeriodo('custom');
    setPageVendedores(1);
  };
  const modalRango = rangoAbierto && (
    <ModalRango desde={fechaInicio} hasta={fechaFin} max={hoyElSalvador} onAplicar={aplicarRango} onCerrar={() => setRangoAbierto(false)} />
  );

  if (isMobile) {
    return (
      <>
      <AnalisisEstadisticasMobile
        theme={theme}
        role={role}
        periodo={periodo}
        setPeriodo={elegirPeriodo}
        fechaInicio={fechaInicio}
        fechaFin={fechaFin}
        onEditarRango={() => elegirPeriodo('custom')}
        metricas={metricas}
        vendedorFilter={vendedorFilter}
        statsVendedores={statsVendedores}
        topClientes={topClientes}
        topProductos={topProductos}
        statsLogistica={statsLogistica}
        puedeVerLogistica={puedeVerLogistica}
        formatearDinero={formatearDinero}
        navigate={navigate}
        resetPage={() => setPageVendedores(1)}
        FiltrosComponent={renderBarra()}
      />
      {modalRango}
      </>
    );
  }

  // Bloqueo estricto para rol vendedor
  if (role === 'vendedor') {
    return <Navigate to="/vendedor" replace />;
  }

  const mostrarKpisLegacy = false;

  return (
    <PageContainer className="animate-in fade-in duration-500 space-y-6 pb-12">
      {/* CABECERA */}
      <PageHeader
        title="Análisis & Estadísticas"
        statusChip={
          <Etiqueta dominio="rol" valor={theme.key}>
            {theme.label}
          </Etiqueta>
        }
        subtitle="Métricas operativas consolidadas, trazabilidad de solicitudes y rendimiento comercial"
        actions={(
          <div className="flex flex-col items-end gap-1">
            <FiltroSegmentado
              ariaLabel="Período"
              opciones={OPCIONES_PERIODO}
              value={periodo}
              onChange={(valor) => { elegirPeriodo(valor); setPageVendedores(1); }}
            />
            {/* Con Rango, sus fechas van como etiqueta tocable justo debajo del segmentado, alineada a la derecha (a su lado la cabecera crecía: el título se parte). */}
            {periodo === 'custom' && <EtiquetaFechasRango desde={fechaInicio} hasta={fechaFin} onEditar={() => elegirPeriodo('custom')} />}
          </div>
        )}
      />

      {renderBarra()}
      {modalRango}

      {/* TARJETAS KPI MINIMALISTAS */}
      {mostrarKpisLegacy && (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Total Solicitudes */}
        <div 
          onClick={() => navigate('/analisis/solicitudes/todas')}
          className="bg-white p-5 rounded-2xl shadow-[var(--tf-shadow-card)] flex flex-col justify-between hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Solicitudes</span>
            <div className="w-8 h-8 rounded-xl bg-slate-100/80 text-slate-600 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Package size={16} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl lg:text-3xl font-black text-slate-900 tracking-tight">
              {metricas.total}
            </div>
            <div className="text-xs font-medium text-slate-500 mt-1 flex items-center justify-between">
              <span><strong className={`${theme.flujoEstados?.pendiente?.textColor || 'text-rose-600'} font-bold`}>{metricas.pendientes}</strong> pendientes</span>
              <span className="text-[11px] text-slate-600 font-bold group-hover:text-slate-900 group-hover:underline">Ver detalle →</span>
            </div>
          </div>
        </div>

        {/* KPI 2: Tasa de Conversión */}
        <div 
          onClick={() => navigate('/analisis/solicitudes/pedidos')}
          className={`bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between hover:${theme.flujoEstados?.pedidos?.border || 'border-emerald-300'} transition-all cursor-pointer group`}
        >
          <div className="flex items-center justify-between text-slate-400">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Conversión a Pedido</span>
              <div 
                onClick={(e) => e.stopPropagation()}
                className="relative group/tip inline-flex items-center cursor-help"
              >
                <Info size={13} className="text-slate-400 hover:text-slate-600 transition-colors" />
                <div className="absolute bottom-full left-0 sm:left-1/2 sm:-translate-x-1/2 mb-2 w-72 p-3 bg-slate-900/95 backdrop-blur-xs text-white text-[11px] rounded-xl shadow-xl border border-slate-700/80 opacity-0 invisible group-hover/tip:opacity-100 group-hover/tip:visible transition-all duration-150 z-50 pointer-events-none normal-case tracking-normal">
                  <p className="font-bold text-slate-100 mb-1 flex items-center gap-1.5">
                    <TrendingUp size={12} className="text-emerald-400" />
                    Cálculo de la Métrica:
                  </p>
                  <div className="bg-slate-800/90 font-mono text-[10px] px-2.5 py-1.5 rounded-lg border border-slate-700/80 text-emerald-300 font-semibold mb-2">
                    (Ítems ganados ÷ Ítems cerrados) × 100
                  </div>
                  <ul className="text-slate-300 text-[10px] space-y-1 leading-tight list-disc pl-3">
                    <li><strong className="text-white">Numerador:</strong> Ítems ganados (pedido confirmado).</li>
                    <li><strong className="text-white">Denominador:</strong> Ítems cerrados: ganados, ventas perdidas, rechazos y anulaciones.</li>
                    <li><strong className="text-white">Excluye:</strong> Ítems abiertos (Pendiente o Cotizado).</li>
                  </ul>
                </div>
              </div>
            </div>
            <div className={`w-8 h-8 rounded-xl ${theme.flujoEstados?.pedidos?.badge || 'bg-emerald-50 text-emerald-600'} flex items-center justify-center group-hover:scale-105 transition-transform`}>
              <TrendingUp size={16} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl lg:text-3xl font-black text-slate-900 tracking-tight flex items-baseline gap-1">
              {metricas.tasaConversion ?? '—'}
              {metricas.tasaConversion !== null && <span className={`text-sm font-bold ${theme.flujoEstados?.pedidos?.textColor || 'text-emerald-600'}`}>%</span>}
            </div>
            <div className="text-xs font-medium text-slate-500 mt-1 flex items-center justify-between">
              <span title={describirConversionKpi(metricas)}>{subtextoItemsCerrados(metricas.itemsGanados, metricas.itemsCerrados)}</span>
              <span className="text-[11px] text-slate-600 font-bold group-hover:text-slate-900 group-hover:underline">Ver pedidos →</span>
            </div>
          </div>
        </div>

        {/* KPI 3: Monto Cotizado */}
        <div 
          onClick={() => navigate('/analisis/productos')}
          className="bg-white p-5 rounded-2xl shadow-[var(--tf-shadow-card)] flex flex-col justify-between hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Volumen Cotizado</span>
            <div className="w-8 h-8 rounded-xl bg-slate-100/80 text-slate-600 flex items-center justify-center group-hover:scale-105 transition-transform">
              <DollarSign size={16} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl lg:text-3xl font-black text-slate-900 tracking-tight truncate font-mono" title={formatearDinero(metricas.montoCotizadoTotal)}>
              {formatearDinero(metricas.montoCotizadoTotal)}
            </div>
            <div className="text-xs font-medium text-slate-500 mt-1 truncate flex items-center justify-between">
              <span>{formatearDinero(metricas.montoPedidoTotal)} en pedidos</span>
              <span className="text-[11px] text-slate-600 font-bold group-hover:text-slate-900 group-hover:underline">Ver catálogo →</span>
            </div>
            {metricas.enSeguimiento.solicitudes > 0 && (
              <div className="text-[11px] font-medium text-seguimiento mt-0.5 truncate" title="Monto de los ítems en revisión, prórroga o vencidos dentro del volumen cotizado">
                {formatearDinero(metricas.enSeguimiento.monto)} en seguimiento
              </div>
            )}
          </div>
        </div>

        {/* KPI 4: Tiempos Operativos (Cierre Vendedor & Respuesta Comprador) */}
        <div className="surface p-5 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Tiempos Operativos</span>
              {vendedorFilter && (
                <Etiqueta tono="azul" className="truncate max-w-[110px]" title={`Filtrado por: ${vendedorFilter}`}>
                  {vendedorFilter}
                </Etiqueta>
              )}
            </div>
            <div className="w-8 h-8 rounded-xl bg-slate-100/80 text-slate-600 flex items-center justify-center shrink-0">
              <Clock size={16} />
            </div>
          </div>
          <div className="mt-2.5 space-y-2">
            {/* Cierre Vendedor */}
            <div 
              className="flex items-center justify-between gap-2" 
              title={vendedorFilter 
                ? `Tiempo promedio de ${vendedorFilter} para cerrar el pedido tras recibir cotización` 
                : 'Tiempo promedio general de los vendedores para concretar pedidos tras la cotización'
              }
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                <span className="text-xs font-semibold text-slate-700 truncate">
                  {vendedorFilter ? `Cierre (${vendedorFilter.split(' ')[0]})` : 'Cierre Vendedor'}
                </span>
              </div>
              <div className="font-mono font-bold text-slate-900 text-xs shrink-0 flex items-baseline gap-1">
                {metricas.tiempoCierreInfo?.valor !== '---' ? (
                  <>
                    <span className="text-sm font-black">{metricas.tiempoCierreInfo.valor}</span>
                    <span className="text-[10px] font-medium text-slate-500 font-sans">{metricas.tiempoCierreInfo.unidad}</span>
                  </>
                ) : (
                  <span className="text-slate-400">---</span>
                )}
              </div>
            </div>

            {/* Resp. Comprador */}
            <div 
              className="flex items-center justify-between gap-2 border-t border-slate-100 pt-1.5" 
              title={vendedorFilter 
                ? `Tiempo promedio que compras tardó en cotizarle a ${vendedorFilter}` 
                : 'Tiempo promedio general de compras para cotizar las solicitudes recibidas'
              }
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0"></span>
                <span className="text-xs font-semibold text-slate-700 truncate">
                  {vendedorFilter ? `Compras a ${vendedorFilter.split(' ')[0]}` : 'Resp. Comprador'}
                </span>
              </div>
              <div className="font-mono font-bold text-slate-900 text-xs shrink-0 flex items-baseline gap-1">
                {metricas.tiempoRespuestaInfo?.valor !== '---' ? (
                  <>
                    <span className="text-sm font-black">{metricas.tiempoRespuestaInfo.valor}</span>
                    <span className="text-[10px] font-medium text-slate-500 font-sans">{metricas.tiempoRespuestaInfo.unidad}</span>
                  </>
                ) : (
                  <span className="text-slate-400">---</span>
                )}
              </div>
            </div>
          </div>
          <div className="mt-2 text-[10px] text-slate-400 font-medium truncate flex items-center justify-between border-t border-slate-50 pt-1">
            <span>{vendedorFilter ? 'Cotiz. → Pedido vend.' : 'Cotiz. → Pedido (Global)'}</span>
            <span>{vendedorFilter ? 'Creac. → Cotiz. compras' : 'Creac. → Cotiz. (Global)'}</span>
          </div>
        </div>
      </div>

      )}

      {/* SECCIÓN PRINCIPAL: FLUJO DE ESTADOS Y TOP CLIENTES */}
      <MetricasRotativas metricas={metricas} vendedorFilter={vendedorFilter} formatearDinero={formatearDinero} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Embudo de Estados (2 columnas) con enlaces directos */}
        <div className="surface lg:col-span-2 p-6 rounded-2xl">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-black text-slate-900 tracking-tight">
                Flujo de Estado de Solicitudes
              </h2>
              <p className="text-xs text-slate-400 font-medium">
                Ciclo de vida de RFQs y Pedidos Manuales (clic en cualquier barra para ver el detalle)
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/analisis/solicitudes/todas')}
              className="text-xs font-bold text-slate-600 hover:text-slate-900 hover:underline flex items-center gap-1 cursor-pointer"
            >
              Ver todas ({metricas.total}) <ArrowUpRight size={13} />
            </button>
          </div>

          <div className="space-y-3.5">
            {[
              { 
                tipo: 'pendiente',
                label: 'Pendiente de Cotizar', 
                count: metricas.pendientes, 
                icon: Clock,
                iconBg: theme.flujoEstados?.pendiente?.iconBg || 'bg-amber-50 text-amber-600 border-amber-200/80',
                barGradient: theme.flujoEstados?.pendiente?.barGradient || 'from-amber-500 to-amber-600',
                subGradient: theme.flujoEstados?.pendiente?.subGradient || 'from-amber-400 to-amber-500',
                textColor: theme.flujoEstados?.pendiente?.textColor || 'text-amber-700',
                desc: 'Solicitudes en espera de cotización por compras',
                completas: metricas.pendientes,
                parciales: 0
              },
              { 
                tipo: 'cotizadas',
                label: 'Respondido por Compras',
                count: metricas.cotizadas, 
                icon: DollarSign,
                iconBg: theme.flujoEstados?.cotizadas?.iconBg || 'bg-sky-50 text-sky-600 border-sky-200/80',
                barGradient: theme.flujoEstados?.cotizadas?.barGradient || 'from-sky-500 to-blue-600',
                subGradient: theme.flujoEstados?.cotizadas?.subGradient || 'from-sky-400 to-blue-400',
                textColor: theme.flujoEstados?.cotizadas?.textColor || 'text-sky-700',
                desc: 'Con respuesta de Compras, sin pedido aún',
                completas: metricas.respondidasCompletas,
                parciales: metricas.respondidasParciales,
                subdetail: `${metricas.respondidasCompletas} completas · ${metricas.respondidasParciales} parciales`
              },
              { 
                tipo: 'pedidos',
                label: 'Pedidos Confirmados / Cerrados',
                count: metricas.pedidos, 
                icon: CheckCircle2,
                iconBg: theme.flujoEstados?.pedidos?.iconBg || 'bg-emerald-50 text-emerald-600 border-emerald-200/80',
                barGradient: theme.flujoEstados?.pedidos?.barGradient || 'from-emerald-500 to-teal-600',
                subGradient: theme.flujoEstados?.pedidos?.subGradient || 'from-emerald-400 to-teal-400',
                textColor: theme.flujoEstados?.pedidos?.textColor || 'text-emerald-700',
                desc: 'Aprobadas para adquisición y entrega logística',
                completas: metricas.pedidosCompletos,
                parciales: metricas.pedidosParciales + metricas.pedidosConAnulaciones,
                subdetail: `${metricas.pedidosCompletos} completos · ${metricas.pedidosConAnulaciones} con anulaciones · ${metricas.pedidosParciales} parciales`
              },
              {
                tipo: 'seguimiento',
                label: 'En seguimiento de cliente',
                count: metricas.enSeguimiento.solicitudes,
                icon: Clock,
                iconBg: 'bg-seguimiento-soft text-seguimiento border-seguimiento/30',
                barGradient: 'from-seguimiento-claro to-seguimiento',
                subGradient: 'from-seguimiento-soft to-seguimiento-claro',
                textColor: 'text-seguimiento',
                desc: DESCRIPCION_EN_SEGUIMIENTO,
                titulo: TITULO_EN_SEGUIMIENTO,
                completas: metricas.enSeguimiento.solicitudes,
                parciales: 0,
                subdetail: metricas.enSeguimiento.solicitudes > 0
                  ? Object.entries(FASES_SEGUIMIENTO)
                    .filter(([fase]) => metricas.enSeguimiento.porFase[fase])
                    .map(([fase, datos]) => `${metricas.enSeguimiento.porFase[fase]} ${datos.etiqueta.toLowerCase()}`)
                    .join(' · ')
                  : null
              },
              {
                tipo: 'anuladas',
                label: 'Anuladas',
                count: metricas.anuladas,
                icon: Ban,
                iconBg: 'bg-rose-50 text-rose-500 border-rose-200/80',
                barGradient: 'from-rose-400 to-rose-600',
                subGradient: 'from-rose-300 to-rose-500',
                textColor: 'text-rose-600',
                desc: 'Solicitudes canceladas o anuladas en el período',
                completas: metricas.anuladas,
                parciales: metricas.anuladasParcial,
                subdetail: metricas.anuladasParcial > 0
                  ? `${metricas.anuladas} completas · ${metricas.anuladasParcial} con ítems anulados`
                  : null
              },
              {
                tipo: 'ventas-perdidas',
                label: 'Ventas Perdidas / Rechazos',
                count: metricas.ventasPerdidas + metricas.rechazos,
                icon: AlertCircle,
                iconBg: 'bg-orange-50 text-orange-600 border-orange-200/80',
                barGradient: 'from-orange-400 to-red-500',
                subGradient: 'from-orange-300 to-red-400',
                textColor: 'text-orange-700',
                desc: 'Ítems cotizados que no se concretaron',
                completas: metricas.ventasPerdidas,
                parciales: metricas.rechazos,
                subdetail: textoItemsEnSolicitudes(metricas.ventasPerdidas + metricas.rechazos, metricas.solicitudesConPerdida),
                tituloSubdetail: `${metricas.ventasPerdidas} ventas perdidas · ${metricas.rechazos} rechazos`,
                tituloCompletas: `${metricas.ventasPerdidas} ventas perdidas`,
                tituloParciales: `${metricas.rechazos} rechazos`,
                sinPorcentaje: true, // cuenta ítems, no solicitudes: no es un porcentaje de las solicitudes del período (podría pasar de 100 %)
                ruta: 'ventas-perdidas'
              }
            ].map((item) => {
              const porcentaje = metricas.total > 0 
                ? Number(((item.count / metricas.total) * 100).toFixed(1))
                : 0;
              const IconComponent = item.icon;
              const totalSegmentos = (item.completas || 0) + (item.parciales || 0);
              const pctCompletas = totalSegmentos > 0 
                ? ((item.completas || 0) / totalSegmentos) * 100 
                : 100;
              const pctParciales = totalSegmentos > 0 
                ? ((item.parciales || 0) / totalSegmentos) * 100 
                : 0;

              return (
                <div 
                  key={item.tipo}
                  onClick={() => navigate(`/analisis/solicitudes/${item.ruta || item.tipo}`)}
                  className="p-4 bg-slate-50/70 hover:bg-white rounded-xl border border-slate-200/70 hover:border-slate-300 hover:shadow-xs transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-lg ${item.iconBg} flex items-center justify-center shrink-0 border shadow-2xs group-hover:scale-105 transition-transform`}>
                        <IconComponent size={15} />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-800 group-hover:text-slate-900 transition-colors">
                            {item.label}
                          </span>
                          <ChevronRight size={13} className="text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                        </div>
                        <p className="text-[11px] text-slate-400 font-medium" title={item.titulo}>
                          {item.desc}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="flex items-baseline justify-end gap-1.5">
                        <span className={`text-base font-black ${item.textColor} font-mono`}>
                          {item.count}
                        </span>
                        {!item.sinPorcentaje && (
                          <Etiqueta tono="suave" tamano="normal" mono>
                            {porcentaje}%
                          </Etiqueta>
                        )}
                      </div>
                      {item.subdetail && (
                        <span className="text-[10px] font-medium text-slate-400 block mt-0.5" title={item.tituloSubdetail}>
                          {item.subdetail}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Barra corporativa con micro-regla y segmentación */}
                  <div className="relative w-full h-2.5 bg-slate-200/60 rounded-md p-0.5 border border-slate-200/80 shadow-inner overflow-hidden flex items-center">
                    {/* Ticks guía de escala 25%, 50%, 75% (la fila de ítems no es una escala de porcentaje) */}
                    {!item.sinPorcentaje && (
                      <div className="absolute inset-0 flex justify-between px-[25%] pointer-events-none opacity-25 z-0">
                        <div className="w-px h-full bg-slate-400" />
                        <div className="w-px h-full bg-slate-400" />
                      </div>
                    )}

                    {/* Barra rellena proporcional */}
                    {/* Con `sinPorcentaje` (ítems, no solicitudes) la barra deja de ser un porcentaje: queda llena y solo reparte el total entre sus dos segmentos */}
                    {(item.sinPorcentaje ? item.count > 0 : porcentaje > 0) && (
                      <div 
                        className="h-full rounded-xs flex overflow-hidden shadow-xs transition-all duration-700 relative z-10"
                        style={{ width: `${item.sinPorcentaje ? 100 : porcentaje}%` }}
                      >
                        {/* Segmento principal (Completas) */}
                        <div 
                          className={`h-full bg-gradient-to-r ${item.barGradient} transition-all duration-500`}
                          style={{ width: pctParciales > 0 ? `${pctCompletas}%` : '100%' }}
                          title={item.tituloCompletas || (item.completas ? `${item.completas} completas` : undefined)}
                        />
                        {/* Segmento secundario (Parciales si existen) */}
                        {pctParciales > 0 && (
                          <div 
                            className={`h-full bg-gradient-to-r ${item.subGradient || item.barGradient} border-l border-white/40 transition-all duration-500`}
                            style={{ width: `${pctParciales}%` }}
                            title={item.tituloParciales || `${item.parciales} parciales`}
                          />
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top 5 Clientes */}
        <div className="surface p-5 rounded-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                  Top Clientes
                </h2>
                <p className="text-[11px] text-slate-400 font-medium">
                  Mayor volumen de solicitudes
                </p>
              </div>
              <div className="w-8 h-8 rounded-xl bg-slate-100/80 text-slate-500 flex items-center justify-center shrink-0">
                <Users size={15} />
              </div>
            </div>

            {topClientes.length === 0 ? (
              <div className="text-center py-10 text-slate-400 text-xs font-medium">
                No hay registros en el período
              </div>
            ) : (
              <div className="space-y-2.5 mt-2">
                {topClientes.map((c, idx) => {
                  const maxTotal = topClientes[0]?.total || 1;
                  const pct = Math.max(8, Math.round((c.total / maxTotal) * 100));
                  const pedidosRatio = c.total > 0 ? (c.pedidos / c.total) : 0;
                  const pedidosPct = Math.round(pedidosRatio * 100);

                  return (
                    <div 
                      key={idx} 
                      className="p-2.5 rounded-xl hover:bg-slate-50/80 border border-transparent hover:border-slate-200/70 transition-all cursor-pointer group space-y-2"
                      onClick={() => navigate(`/analisis/cliente/${encodeURIComponent(c.cliente)}`)}
                      title={`Ver historial de ${c.cliente}`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-6 h-6 rounded-md bg-slate-900 text-white font-mono font-bold text-[10px] flex items-center justify-center shrink-0 shadow-2xs group-hover:bg-blue-600 transition-colors">
                            {c.cliente ? c.cliente.charAt(0).toUpperCase() : 'C'}
                          </div>
                          <span className="font-semibold text-slate-800 truncate group-hover:text-primary-strong transition-colors" title={c.cliente}>
                            <span className="text-slate-400 font-mono text-[10px] mr-1">#{idx + 1}</span>
                            {c.cliente}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px]">
                          <span className="font-bold text-slate-800">{c.total}</span>
                          <span className="text-slate-400 text-[10px]">{pluralizar(c.total, 'solicitud', 'solicitudes')}</span>
                          <Etiqueta tono={c.conversion === null ? 'suave' : 'neutral'} mono titulo={describirConversionEntidad(c)}>
                            {formatearConversion(c.conversion)} conv
                          </Etiqueta>
                        </div>
                      </div>

                      {/* Barra Corporativa de Doble Indicador (Volumen + Pedidos Ganados) */}
                      <div className="relative w-full h-2 bg-slate-100/90 rounded-md p-0.5 border border-slate-200/60 shadow-inner flex items-center overflow-hidden">
                        {/* Contenedor proporcional relativo al Top 1 */}
                        <div 
                          className="h-full rounded-xs flex overflow-hidden shadow-2xs transition-all duration-700"
                          style={{ width: `${pct}%` }}
                        >
                          {/* Segmento Pedidos Ganados (Esmeralda por defecto, pero ahora depende del tema) */}
                          {c.pedidos > 0 && (
                            <div 
                              className={`h-full bg-gradient-to-r ${theme.flujoEstados?.pedidos?.barGradient || 'from-emerald-500 to-teal-500'} transition-all duration-500`}
                              style={{ width: `${pedidosPct}%` }}
                              title={`${c.pedidos} ${pluralizar(c.pedidos, 'pedido ganado', 'pedidos ganados')} (${pedidosPct}%)`}
                            />
                          )}
                          {/* Segmento Cotizado / En Proceso (Tema según rol) */}
                          <div 
                            className={`h-full bg-gradient-to-r ${theme.flujoEstados?.cotizadas?.barGradient || 'from-slate-600 to-slate-700'} transition-all duration-500`}
                            style={{ width: c.pedidos > 0 ? `${100 - pedidosPct}%` : '100%' }}
                            title={`${c.total - c.pedidos} cotizadas sin pedido`}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate('/analisis/clientes')}
            className={`mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between text-xs font-semibold ${theme.linkClass} cursor-pointer group transition-colors`}
          >
            <span>Ver todos los clientes</span>
            <ArrowUpRight size={14} className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </button>
        </div>
      </div>

      {/* SECCIÓN NUEVA: TOP PRODUCTOS MÁS COTIZADOS */}
      <div className="surface p-5 rounded-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-slate-100/80 text-slate-500 flex items-center justify-center shrink-0">
              <Layers size={15} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                Top Productos Más Solicitados
              </h2>
              <p className="text-[11px] text-slate-400 font-medium">
                Artículos con mayor demanda y recurrencia
              </p>
            </div>
          </div>

          {/* TOGGLE DE ORDENAMIENTO */}
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center bg-slate-100/80 p-1 rounded-xl border border-slate-200/50">
              <button
                type="button"
                onClick={() => setOrdenarProductosPor('veces')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                  ordenarProductosPor === 'veces'
                    ? 'bg-white text-slate-800 shadow-xs font-semibold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Más solicitados
              </button>
              <button
                type="button"
                onClick={() => setOrdenarProductosPor('ganadas')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                  ordenarProductosPor === 'ganadas'
                    ? 'bg-white text-slate-800 shadow-xs font-semibold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Más ganados
              </button>
              <button
                type="button"
                onClick={() => setOrdenarProductosPor('unidades')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                  ordenarProductosPor === 'unidades'
                    ? 'bg-white text-slate-800 shadow-xs font-semibold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Mayor volumen
              </button>
              <button
                type="button"
                onClick={() => setOrdenarProductosPor('anulaciones')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                  ordenarProductosPor === 'anulaciones'
                    ? 'bg-white text-slate-800 shadow-xs font-semibold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Más anulaciones
              </button>
              <button
                type="button"
                onClick={() => setOrdenarProductosPor('ventasPerdidas')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                  ordenarProductosPor === 'ventasPerdidas'
                    ? 'bg-white text-orange-700 shadow-xs font-semibold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Más ventas perdidas
              </button>
              <button
                type="button"
                onClick={() => setOrdenarProductosPor('rechazos')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                  ordenarProductosPor === 'rechazos'
                    ? 'bg-white text-amber-700 shadow-xs font-semibold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Más rechazos
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const params = new URLSearchParams({
                  orden: ordenarProductosPor,
                  periodo,
                  fechaInicio: fechaInicio || '',
                  fechaFin: fechaFin || '',
                  anioHistorico: anioHistorico || ''
                });
                navigate(`/analisis/productos?${params.toString()}`);
              }}
              className={`text-xs font-semibold ${theme.linkClass} flex items-center gap-1 cursor-pointer whitespace-nowrap ml-1 transition-colors`}
            >
              <span>Ver todos</span>
              <ArrowUpRight size={13} />
            </button>
          </div>
        </div>

        {topProductos.length === 0 ? (
          <div className="text-center py-10 text-slate-400 text-xs font-medium">
            No se encontraron productos registrados en el período.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            {topProductos.map((p, idx) => (
              <div 
                key={idx}
                onClick={() => navigate(`/analisis/producto/${encodeURIComponent(p.desc)}`)}
                className="p-3.5 bg-slate-50/70 hover:bg-slate-100/70 rounded-xl border border-slate-200/60 transition-all cursor-pointer flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between text-slate-400 mb-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono font-bold text-slate-400">
                        #{idx + 1}
                      </span>
                      {p.ganadas > 0 && p.abiertos === 0 && (
                        <Etiqueta tono="exito">
                          <CheckCircle2 size={10} className="shrink-0 text-emerald-600" />
                          Ganado
                        </Etiqueta>
                      )}
                    </div>
                    {p.marca && (
                      <Etiqueta tono="suave" className="truncate max-w-[90px]" title={p.marca}>
                        {p.marca}
                      </Etiqueta>
                    )}
                  </div>
                  <h3 className="text-xs font-semibold text-slate-800 line-clamp-2 leading-snug mb-3 group-hover:text-slate-900 transition-colors uppercase" title={p.desc}>
                    {p.desc}
                  </h3>
                </div>
                <div className="pt-2.5 border-t border-slate-200/60 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-400 font-medium">Veces solicitadas</span>
                    <Etiqueta tono="neutral" tamano="normal" mono>
                      {p.vecesSolicitadas}
                    </Etiqueta>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-400 font-medium">Ganados</span>
                    {p.ganadas > 0 ? (
                      <Etiqueta tono="exito" tamano="normal" mono titulo={describirConversion(p)}>
                        <CheckCircle2 size={10} className="shrink-0 text-emerald-600" />
                        <span>{p.ganadas}</span>
                        <span className="text-[9px] font-medium text-emerald-600 font-sans">
                          ({formatearConversion(p.conversion)})
                        </span>
                      </Etiqueta>
                    ) : (
                      <Etiqueta tono="apagado" tamano="normal" mono titulo={describirConversion(p)}>
                        0 ({formatearConversion(p.conversion)})
                      </Etiqueta>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-400 font-medium">Volumen</span>
                    <span className="font-mono font-semibold text-slate-700 text-xs">
                      {p.volumen.toLocaleString()}
                    </span>
                  </div>
                  <BarraApilada titulo="Volumen por estado" unidad="u." reinicio={ordenarProductosPor} segmentos={segmentosDeVolumen(p.unidadesPorEstado)} />
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-400 font-medium">Anulaciones</span>
                    <span className={`font-mono font-semibold text-xs ${p.anulaciones > 0 ? 'text-rose-700' : 'text-slate-400'}`}>
                      {p.anulaciones}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-400 font-medium">Ventas perdidas</span>
                    <span className={`font-mono font-semibold text-xs ${p.ventasPerdidas > 0 ? 'text-orange-700' : 'text-slate-400'}`}>
                      {p.ventasPerdidas}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-400 font-medium">Rechazos</span>
                    <span className={`font-mono font-semibold text-xs ${p.rechazos > 0 ? 'text-amber-700' : 'text-slate-400'}`}>
                      {p.rechazos}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SECCIÓN INFERIOR: RENDIMIENTO POR VENDEDOR Y MONITOREO LOGÍSTICO */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Rendimiento por Vendedor */}
        <div className={`surface ${puedeVerLogistica ? 'lg:col-span-2' : 'lg:col-span-3'} p-5 rounded-2xl flex flex-col justify-between`}>
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                  Rendimiento por Vendedor
                </h2>
                <p className="text-[11px] text-slate-400 font-medium">
                  Actividad y tasa de conversión comercial
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/analisis/vendedores')}
                className={`text-xs font-semibold ${theme.linkClass} flex items-center gap-1 cursor-pointer transition-colors`}
              >
                <span>Ver detalle</span>
                <ArrowUpRight size={13} />
              </button>
            </div>

            {statsVendedores.length === 0 ? (
              <div className="text-center py-10 text-slate-400 text-xs font-medium">
                No hay datos para mostrar
              </div>
            ) : (
              <div
                ref={scrollVendedoresRef}
                onMouseDown={handleDragStartVend}
                onMouseMove={handleDragMoveVend}
                onMouseUp={handleDragEndVend}
                onMouseLeave={handleDragEndVend}
                className="overflow-x-auto overflow-y-auto overscroll-contain cursor-grab active:cursor-grabbing select-none rounded-xl border border-slate-200/70 h-[280px] sm:h-[300px] max-h-[350px]"
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                <table className="min-w-full w-max text-left text-xs">
                  <thead className="sticky top-0 z-10">
                    <tr className="tf-tabla-head">
                      <th className="py-2.5 px-3 whitespace-nowrap">Vendedor</th>
                      <th className="py-2.5 px-3 text-center whitespace-nowrap">Total Solicitudes</th>
                      <th className="py-2.5 px-3 text-center whitespace-nowrap">Cotizadas</th>
                      <th className="py-2.5 px-3 text-center whitespace-nowrap">Pedidos</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap" title={TITULO_CONVERSION}>Conversión</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {paginatedVendedores.map((v) => {
                      return (
                        <tr
                          key={v.clave}
                          onClick={() => navigate(`/analisis/vendedor/${encodeURIComponent(v.nombre)}`)}
                          className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                          title={`Ver historial de ${v.nombre}`}
                        >
                          <td className="py-2.5 px-3 text-slate-800 font-semibold flex items-center gap-2 whitespace-nowrap">
                            <div className="w-6 h-6 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center text-[10px] font-bold shrink-0">
                              {v.nombre[0] || 'V'}
                            </div>
                            <span className="truncate max-w-[180px]">{v.nombre}</span>
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-slate-600 whitespace-nowrap">{v.total}</td>
                          <td className="py-2.5 px-3 text-center font-mono text-slate-600 whitespace-nowrap">{v.cotizadas}</td>
                          <td className={`py-2.5 px-3 text-center font-mono font-bold ${theme.flujoEstados?.pedidos?.textColor || 'text-emerald-700'} whitespace-nowrap`}>{v.pedidos}</td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <Etiqueta tono={v.conversion === null ? 'suave' : 'neutral'} mono titulo={describirConversionEntidad(v)}>
                              {formatearConversion(v.conversion)}
                            </Etiqueta>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* PAGINACIÓN DE VENDEDORES */}
          {totalPagesVendedores > 1 && (
            <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between">
              <button 
                type="button"
                onClick={() => setPageVendedores(prev => Math.max(prev - 1, 1))}
                disabled={safePageVendedores === 1}
                className="px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-200 disabled:opacity-40 disabled:hover:bg-white text-slate-700 font-medium text-xs rounded-lg transition-all cursor-pointer"
              >
                Anterior
              </button>
              <span className="text-[11px] font-medium text-slate-400">
                Página {safePageVendedores} de {totalPagesVendedores} ({statsVendedores.length} {pluralizar(statsVendedores.length, 'vendedor', 'vendedores')})
              </span>
              <button 
                type="button"
                onClick={() => setPageVendedores(prev => Math.min(prev + 1, totalPagesVendedores))}
                disabled={safePageVendedores === totalPagesVendedores}
                className="px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-200 disabled:opacity-40 disabled:hover:bg-white text-slate-700 font-medium text-xs rounded-lg transition-all cursor-pointer"
              >
                Siguiente
              </button>
            </div>
          )}
        </div>

        {/* Resumen Logístico de Órdenes de Compra (Solo Comprador y Administrador) */}
        {puedeVerLogistica && (
          <div className="surface p-5 rounded-2xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                    Estado Logístico
                  </h2>
                  <p className="text-[11px] text-slate-400 font-medium">
                    Órdenes de Compra (OCs)
                  </p>
                </div>
                <div className="w-8 h-8 rounded-xl bg-slate-100/80 text-slate-500 flex items-center justify-center shrink-0">
                  <Truck size={15} />
                </div>
              </div>

              <div className="space-y-2 mt-3">
                <div 
                  onClick={() => navigate('/analisis/logistica')}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-50/70 hover:bg-slate-100/70 border border-slate-200/60 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-medium text-slate-700">Total OCs registradas</span>
                  <span className="text-sm font-bold font-mono text-slate-900">{statsLogistica.total}</span>
                </div>

                <div 
                  onClick={() => navigate('/analisis/logistica/transito')}
                  className="flex items-center justify-between p-3 rounded-xl bg-amber-50/50 hover:bg-amber-100/50 border border-amber-200/60 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-medium text-amber-900 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                    En Tránsito / Despachadas
                  </span>
                  <span className="text-sm font-bold font-mono text-amber-800">{statsLogistica.enTransito}</span>
                </div>

                <div 
                  onClick={() => navigate('/analisis/logistica/aduana')}
                  className="flex items-center justify-between p-3 rounded-xl bg-sky-50/50 hover:bg-sky-100/50 border border-sky-200/60 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-medium text-sky-900 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-sky-500" />
                    En Aduana / Revisión
                  </span>
                  <span className="text-sm font-bold font-mono text-sky-800">{statsLogistica.enAduana}</span>
                </div>

                <div 
                  onClick={() => navigate('/analisis/logistica/entregadas')}
                  className="flex items-center justify-between p-3 rounded-xl bg-emerald-50/50 hover:bg-emerald-100/50 border border-emerald-200/60 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-medium text-emerald-900 flex items-center gap-2">
                    <CheckCircle2 size={13} className="text-emerald-600" />
                    Entregadas / Finalizadas
                  </span>
                  <span className="text-sm font-bold font-mono text-emerald-800">{statsLogistica.entregadas}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/analisis/logistica')}
              className={`mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between text-xs font-semibold ${theme.linkClass} cursor-pointer group transition-colors`}
            >
              <span>Ver todas las órdenes de compra</span>
              <ArrowUpRight size={14} className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </button>
          </div>
        )}
      </div>
    </PageContainer>
  );
};
