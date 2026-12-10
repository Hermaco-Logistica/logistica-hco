import React from 'react';
import { pluralizar } from '../../utils/pluralizar';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { useInView, useCountUp } from '../../hooks/useInView';
import {
  Package,
  TrendingUp,
  CheckCircle2,
  Clock,
  DollarSign,
  Users,
  Truck,
  ArrowUpRight,
  ChevronRight,
  Ban,
  AlertCircle
} from 'lucide-react';
import { MetricasRotativas } from './components/MetricasRotativas';
import { FASES_SEGUIMIENTO } from '../../utils/faseSeguimiento';
import { Etiqueta } from '../../components/Etiqueta';
import { BarraApilada } from '../../components/BarraApilada';
import { describirConversion, formatearConversion } from './utils/resumenProductos';
import { describirConversionEntidad } from './utils/resumenEntidades';
import { describirConversionKpi, subtextoCerradosCorto } from './utils/textosConversion';
import { textoItemsEnSolicitudes } from './utils/perdidasPorItem';
import { DESCRIPCION_EN_SEGUIMIENTO, TITULO_EN_SEGUIMIENTO } from './utils/textosSeguimiento';
import { segmentosDeVolumen } from './utils/segmentosVolumen';
import { FiltroSegmentado } from '../../components/filtros';
import { OPCIONES_PERIODO } from './opcionesPeriodo';
import { EtiquetaFechasRango } from './components/EtiquetaFechasRango';

/* ============================================================================
   PRIMITIVOS MÓVILES
   Todos reutilizan tu paleta (slate-900 / bordes slate-200/80 / shadow-xs /
   rounded-2xl / mono para números) — solo cambia la COMPOSICIÓN para mobile.
   ========================================================================== */

/** Chip de estadística — icono en círculo de color + valor + etiqueta (como Walk step / Sleep en image2) */
// eslint-disable-next-line no-unused-vars
function StatChip({ icon: Icon, iconBg, iconColor, value, unit, label }) {
  return (
    <div className="flex-1 min-w-0 bg-slate-50/70 border border-slate-200/60 rounded-2xl p-3 flex flex-col gap-2">
      <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
        <Icon size={15} className={iconColor} />
      </div>
      <div className="min-w-0">
        <div className="flex items-baseline gap-1 truncate">
          <span className="text-sm font-black text-slate-900 font-mono truncate">{value}</span>
          {unit && <span className="text-[10px] font-semibold text-slate-400">{unit}</span>}
        </div>
        <p className="text-[10px] font-medium text-slate-400 truncate">{label}</p>
      </div>
    </div>
  );
}

/** Fila de lista tipo "Recently uploaded" — avatar iniciales + nombre + badge derecha, con soporte para barra de progreso */
function ListRow({ initials, title, subtitle, badgeValue, badgeTono, onClick, index, total, pedidos, conversion, tituloConversion, maxTotal, theme }) {
  if (total !== undefined && maxTotal !== undefined) {
    const pct = Math.max(5, Math.round((total / maxTotal) * 100));
    const pedidosRatio = total > 0 ? (pedidos / total) : 0;
    const pedidosPct = Math.round(pedidosRatio * 100);

    return (
      <div
        onClick={onClick}
        className="flex items-center gap-3 py-2.5 px-1 active:bg-slate-50 rounded-xl transition-colors cursor-pointer"
      >
        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 border shadow-xs ${theme?.flujoEstados?.cotizadas?.iconBg || 'bg-slate-100 text-slate-600 border-slate-200/70'}`}>
          {initials}
        </div>
        
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-xs font-semibold text-slate-800 line-clamp-2 break-words">
              {index !== undefined && <span className="text-[10px] text-slate-400 font-mono font-normal mr-1">#{index + 1}</span>}
              {title}
            </p>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-bold text-slate-900 font-mono">{total}</span>
              <Etiqueta tono={conversion === null || conversion === undefined ? 'suave' : 'neutral'} mono titulo={tituloConversion}>
                {formatearConversion(conversion)}
              </Etiqueta>
            </div>
          </div>
          
          {/* Barra minimalista pero conservando el "encaje" corporativo */}
          <div className="relative w-full h-2 bg-slate-100/90 rounded-full p-[1.5px] border border-slate-200/60 shadow-inner flex items-center">
            <div 
              className="h-full rounded-full flex overflow-hidden shadow-2xs transition-all duration-700"
              style={{ width: `${pct}%` }}
            >
              {pedidos > 0 && (
                <div 
                  className={`h-full bg-gradient-to-r ${theme?.flujoEstados?.pedidos?.barGradient || 'from-emerald-500 to-teal-500'} transition-all duration-500`}
                  style={{ width: `${pedidosPct}%` }}
                />
              )}
              <div 
                className={`h-full bg-gradient-to-r ${theme?.flujoEstados?.cotizadas?.barGradient || 'from-slate-500 to-slate-600'} transition-all duration-500`}
                style={{ width: pedidos > 0 ? `${100 - pedidosPct}%` : '100%' }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={onClick}
      className="flex items-center gap-3 py-2.5 px-1 active:bg-slate-50 rounded-xl transition-colors cursor-pointer"
    >
      <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-[11px] font-bold shrink-0 border border-slate-200/70">
        {initials}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-slate-800 truncate">{title}</p>
        <p className="text-[10px] text-slate-400 font-medium truncate">{subtitle}</p>
      </div>
      <Etiqueta tono={badgeTono} tamano="normal" mono className="shrink-0">
        {badgeValue}
      </Etiqueta>
      <ChevronRight size={14} className="text-slate-300 shrink-0" />
    </div>
  );
}

/* ============================================================================
   SECCIONES
   ========================================================================== */

/**
 * 1. Selector de período: el mismo FiltroSegmentado que en escritorio (mismas opciones y rótulos), en variante carrusel: en móvil no cabe y
 * se desplaza en horizontal (difuminado, última opción asomada, flechas, opción activa a la vista). "Rango" no cambia la opción activa: el
 * padre abre el modal de fechas y solo Aplicar cambia el período.
 */
function MobilePeriodStrip({ periodo, setPeriodo, onChange }) {
  return (
    <FiltroSegmentado
      carrusel
      ariaLabel="Período"
      opciones={OPCIONES_PERIODO}
      value={periodo}
      onChange={(valor) => { setPeriodo(valor); onChange?.(); }}
    />
  );
}

/** Anillo de progreso circular con estilo corporativo (gradiente, grosor fino, y "encaje") */
function RingStat({ pct = 0, size = 148, casingStroke = 14, innerStroke = 8, gradientId = 'ringGrad', children, isVisible = false }) {
  // Radio ajustado para evitar que los bordes del encaje se corten en el SVG
  const r = (size - casingStroke - 2) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = isVisible ? c * (1 - clamped / 100) : c;
  
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#0d9488" />
          </linearGradient>
          {/* Filtro para la sombra interior del "encaje" (simula shadow-inner) */}
          <filter id="innerShadow" x="-20%" y="-20%" width="140%" height="140%">
            <feOffset dx="0" dy="1"/>
            <feGaussianBlur stdDeviation="2" result="offset-blur"/>
            <feComposite operator="out" in="SourceGraphic" in2="offset-blur" result="inverse"/>
            <feFlood floodColor="black" floodOpacity="0.1" result="color"/>
            <feComposite operator="in" in="color" in2="inverse" result="shadow"/>
            <feComposite operator="over" in="shadow" in2="SourceGraphic"/>
          </filter>
          {/* Sombra suave para la línea de progreso (simula shadow-xs) */}
          <filter id="ringShadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="1" stdDeviation="1" floodOpacity="0.2" />
          </filter>
        </defs>
        
        {/* Fondo del encaje (simula bg-slate-200/60) */}
        <circle 
          cx={size / 2} cy={size / 2} r={r} 
          stroke="#f1f5f9" 
          strokeWidth={casingStroke} 
          fill="none" 
          filter="url(#innerShadow)"
        />
        
        {/* Bordes del encaje (simula border-slate-200/80) */}
        <circle cx={size / 2} cy={size / 2} r={r + casingStroke/2} stroke="#e2e8f0" strokeWidth="1" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r - casingStroke/2} stroke="#e2e8f0" strokeWidth="1" fill="none" />

        {/* Ticks simulados (25%, 50%, 75%) opcionales para mayor fidelidad */}
        <circle 
          cx={size / 2} cy={size / 2} r={r} 
          stroke="#cbd5e1" strokeWidth={innerStroke} fill="none" 
          strokeDasharray={`1 ${c/4 - 1}`}
          opacity="0.6"
        />

        {/* Línea principal rellena (más delgada que el encaje para dejar "padding") */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={`url(#${gradientId})`}
          strokeWidth={innerStroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={offset}
          filter="url(#ringShadow)"
          style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

/** 2. Hero — anillo de Tasa de Conversión + 3 celdas de apoyo (Total / Pendientes / Monto) */
function MobileHeroCard({ metricas, formatearDinero, onVerPedidos }) {
  const { ref, isInView } = useInView({ threshold: 0.1 });
  const pct = Number(metricas.tasaConversion) || 0;

  const animatedTasa = useCountUp(pct, 1200, isInView);
  const animatedTotal = useCountUp(metricas.total, 1200, isInView);
  const animatedPendientes = useCountUp(metricas.pendientes, 1200, isInView);
  const animatedMontoCotizado = useCountUp(metricas.montoCotizadoTotal, 1200, isInView);

  return (
    <div ref={ref}>
      <div className={`surface p-5 transition-all duration-700 ease-out transform ${isInView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
        <div className="flex items-center justify-between mb-1">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Conversión a Pedido</p>
            <p className="text-[11px] text-slate-400 font-medium">Ítems ganados ÷ cerrados</p>
          </div>
        </div>

        <div className="flex items-center justify-center py-2 mt-1">
          <RingStat pct={pct} isVisible={isInView}>
            <span className="text-3xl font-black text-slate-900 tracking-tight">{metricas.tasaConversion === null ? '—' : `${animatedTasa.toFixed(1)}%`}</span>
            <span className="text-[10px] font-semibold text-slate-400 mt-0.5" title={describirConversionKpi(metricas)}>
              {subtextoCerradosCorto(metricas.itemsGanados, metricas.itemsCerrados)}
            </span>
          </RingStat>
        </div>

        <div className="grid grid-cols-2 gap-2.5 mt-3">
          <div className="bg-slate-50/70 border border-slate-200/60 rounded-2xl p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Solicitudes</p>
            <p className="text-lg font-black text-slate-900 font-mono mt-0.5">{Math.round(animatedTotal)}</p>
            <p className="text-[10px] text-slate-400 font-medium mt-0.5">
              <span className="text-rose-600 font-bold">{Math.round(animatedPendientes)}</span> pendientes
            </p>
          </div>
          <div className="bg-slate-50/70 border border-slate-200/60 rounded-2xl p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Volumen Cotiz.</p>
            <p className="text-lg font-black text-slate-900 font-mono mt-0.5 truncate" title={formatearDinero(metricas.montoCotizadoTotal)}>
              {formatearDinero(animatedMontoCotizado)}
            </p>
            <p className="text-[10px] text-slate-400 font-medium mt-0.5 truncate">
              {formatearDinero(metricas.montoPedidoTotal)} en pedidos
            </p>
            {metricas.enSeguimiento?.solicitudes > 0 && (
              <p className="text-[10px] text-amber-700 font-medium truncate">
                {formatearDinero(metricas.enSeguimiento.monto)} en seguimiento
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onVerPedidos}
          className="mt-3 w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
        >
          Ver pedidos ganados <ArrowUpRight size={13} />
        </button>
      </div>
    </div>
  );
}

/** 3. Flujo de estados — diseño idéntico a desktop */
function MobileFlujoCard({ theme, metricas, onVerTodas, onVerEstado }) {
  const { ref, isInView } = useInView({ threshold: 0.1 });
  
  const items = [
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
      label: 'Pedidos Confirmados / Parciales', 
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
      count: metricas.enSeguimiento?.solicitudes || 0,
      icon: Clock,
      iconBg: 'bg-seguimiento-soft text-seguimiento border-seguimiento/30',
      barGradient: 'from-seguimiento-claro to-seguimiento',
      subGradient: 'from-seguimiento-soft to-seguimiento-claro',
      textColor: 'text-seguimiento',
      desc: DESCRIPCION_EN_SEGUIMIENTO,
      titulo: TITULO_EN_SEGUIMIENTO,
      completas: metricas.enSeguimiento?.solicitudes || 0,
      parciales: 0,
      subdetail: metricas.enSeguimiento?.solicitudes > 0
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
      desc: 'Solicitudes canceladas o anuladas',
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
  ];

  return (
    <div ref={ref}>
      <div className={`surface p-5 transition-all duration-700 ease-out transform ${isInView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 tracking-tight">Flujo de Solicitudes</h2>
            <p className="text-[11px] text-slate-400 font-medium">RFQs y Pedidos Manuales</p>
          </div>
          <button type="button" onClick={onVerTodas} className="text-[11px] font-bold text-slate-500 flex items-center gap-0.5 shrink-0">
            Todas ({metricas.total}) <ArrowUpRight size={12} />
          </button>
        </div>

        <div className="space-y-2.5">
          {items.map((item) => {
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
                onClick={() => onVerEstado && onVerEstado(item.ruta || item.tipo)}
                title={item.titulo}
                className="p-3 bg-slate-50/70 active:bg-slate-100 rounded-2xl border border-slate-200/60 transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-7 h-7 rounded-lg ${item.iconBg} flex items-center justify-center shrink-0 border border-black/5`}>
                      <IconComponent size={14} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-xs font-semibold text-slate-800 line-clamp-2 break-words">
                          {item.label}
                        </span>
                        <ChevronRight size={12} className="text-slate-400 shrink-0" />
                      </div>
                      {item.subdetail && (
                        <p className="text-[10px] text-slate-400 font-medium truncate mt-0.5" title={item.tituloSubdetail}>
                          {item.subdetail}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-baseline justify-end gap-1.5 shrink-0 pl-2">
                    <span className={`text-sm font-black ${item.textColor} font-mono`}>
                      {item.count}
                    </span>
                    {!item.sinPorcentaje && (
                      <Etiqueta tono="suave" mono>
                        {porcentaje}%
                      </Etiqueta>
                    )}
                  </div>
                </div>

                {/* Barra corporativa con micro-regla y segmentación */}
                <div className="relative w-full h-2 bg-slate-200/60 rounded-md p-0.5 border border-slate-200/80 shadow-inner overflow-hidden flex items-center">
                  {/* Ticks guía de escala 25%, 50%, 75% (la fila de ítems no es una escala de porcentaje) */}
                  {!item.sinPorcentaje && (
                    <div className="absolute inset-0 flex justify-between px-[25%] pointer-events-none opacity-25 z-0">
                      <div className="w-px h-full bg-slate-400" />
                      <div className="w-px h-full bg-slate-400" />
                    </div>
                  )}

                  {/* Barra rellena proporcional; con `sinPorcentaje` (ítems, no solicitudes) queda llena y solo reparte el total entre sus dos segmentos */}
                  {(item.sinPorcentaje ? item.count > 0 : porcentaje > 0) && (
                    <div 
                      className="h-full rounded-xs flex overflow-hidden shadow-xs transition-all duration-700 relative z-10"
                      style={{ width: `${item.sinPorcentaje ? 100 : porcentaje}%` }}
                    >
                      {/* Segmento principal (Completas) */}
                      <div 
                        className={`h-full bg-gradient-to-r ${item.barGradient} transition-all duration-500`}
                        style={{ width: pctParciales > 0 ? `${pctCompletas}%` : '100%' }}
                        title={item.tituloCompletas}
                      />
                      {/* Segmento secundario (Parciales si existen) */}
                      {pctParciales > 0 && (
                        <div 
                          className={`h-full bg-gradient-to-r ${item.subGradient || item.barGradient} border-l border-white/40 transition-all duration-500`}
                          style={{ width: `${pctParciales}%` }}
                          title={item.tituloParciales}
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
    </div>
  );
}

/** 4. Tiempos operativos — 2 chips de color, como Walk step / Sleep de la referencia */
function MobileTiemposRow({ metricas }) {
  const { ref, isInView } = useInView({ threshold: 0.1 });
  return (
    <div ref={ref}>
      <div className={`flex gap-2.5 transition-all duration-700 ease-out transform ${isInView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
        <StatChip
          icon={CheckCircle2}
          iconBg="bg-emerald-50"
          iconColor="text-emerald-600"
          value={metricas.tiempoCierreInfo?.valor !== '---' ? metricas.tiempoCierreInfo.valor : '???'}
          unit={metricas.tiempoCierreInfo?.valor !== '---' ? metricas.tiempoCierreInfo.unidad : ''}
          label="Cierre Vendedor"
        />
        <StatChip
          icon={Clock}
          iconBg="bg-sky-50"
          iconColor="text-sky-600"
          value={metricas.tiempoRespuestaInfo?.valor !== '---' ? metricas.tiempoRespuestaInfo.valor : '???'}
          unit={metricas.tiempoRespuestaInfo?.valor !== '---' ? metricas.tiempoRespuestaInfo.unidad : ''}
          label="Resp. Comprador"
        />
      </div>
    </div>
  );
}

/** 5. Top Clientes / Vendedores — lista de filas, con tabs internas si se combinan */
// eslint-disable-next-line no-unused-vars
function MobileTopListCard({ theme, title, subtitle, icon: Icon, items, onVerTodos, emptyText }) {
  const { ref, isInView } = useInView({ threshold: 0.1 });
  return (
    <div ref={ref}>
      <div className={`surface p-5 transition-all duration-700 ease-out transform ${isInView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
        <div className="flex items-center justify-between mb-1">
          <div>
            <h2 className="text-sm font-bold text-slate-900 tracking-tight">{title}</h2>
            <p className="text-[11px] text-slate-400 font-medium">{subtitle}</p>
          </div>
          <div className="w-8 h-8 rounded-xl bg-slate-100/80 text-slate-500 flex items-center justify-center shrink-0">
            <Icon size={15} />
          </div>
        </div>

        {items.length === 0 ? (
          <div className="text-center py-8 text-slate-400 text-xs font-medium">{emptyText}</div>
        ) : (
          <div className="divide-y divide-slate-100 mt-1">
            {items.map((it, i) => (
              <ListRow key={i} theme={theme} {...it} />
            ))}
          </div>
        )}

        {onVerTodos && (
          <button
            type="button"
            onClick={onVerTodos}
            className="mt-3 pt-3 border-t border-slate-100 w-full flex items-center justify-between text-xs font-semibold text-slate-600"
          >
            <span>Ver todos</span>
            <ArrowUpRight size={13} />
          </button>
        )}
      </div>
    </div>
  );
}

/** 6. Top Productos — scroll horizontal de cards compactas (snap) */
function MobileProductosScroll({ productos, onSelect, onVerTodos }) {
  const { ref, isInView } = useInView({ threshold: 0.1 });
  return (
    <div ref={ref}>
      <div className={`surface p-5 transition-all duration-700 ease-out transform ${isInView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 tracking-tight">Top Productos</h2>
            <p className="text-[11px] text-slate-400 font-medium">Más solicitados en el período</p>
          </div>
          <button type="button" onClick={onVerTodos} className="text-[11px] font-bold text-slate-500 flex items-center gap-0.5 shrink-0">
            Todos <ArrowUpRight size={12} />
          </button>
        </div>

        {productos.length === 0 ? (
          <div className="text-center py-8 text-slate-400 text-xs font-medium">Sin productos en el período.</div>
        ) : (
          <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory [&::-webkit-scrollbar]:hidden -mx-5 px-5">
            {productos.map((p, idx) => (
              <div
                key={idx}
                onClick={() => onSelect(p)}
                className="snap-start shrink-0 w-[168px] p-3.5 bg-slate-50/70 rounded-2xl border border-slate-200/60 active:bg-slate-100/70 transition-colors"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-mono font-bold text-slate-400">#{idx + 1}</span>
                  {p.ganadas > 0 && p.abiertos === 0 && (
                    <Etiqueta tono="exito">
                      <CheckCircle2 size={9} /> Ganado
                    </Etiqueta>
                  )}
                </div>
                <h3 className="text-xs font-semibold text-slate-800 line-clamp-2 leading-snug mb-3 uppercase min-h-[32px]">
                  {p.desc}
                </h3>
                <div className="pt-2 border-t border-slate-200/60 space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-400">Solicitado</span>
                    <span className="font-mono font-semibold text-slate-700">{p.vecesSolicitadas}x</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-400">Ganados</span>
                    {p.ganadas > 0 ? (
                      <Etiqueta tono="exito" mono titulo={describirConversion(p)}>
                        {p.ganadas}x
                        <span className="text-[9px] text-emerald-600 font-sans ml-0.5">
                          ({formatearConversion(p.conversion)})
                        </span>
                      </Etiqueta>
                    ) : (
                      <span className="font-mono font-medium text-slate-400 text-[10px]">0</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-400">Volumen</span>
                    <span className="font-mono font-semibold text-slate-700">{p.volumen.toLocaleString()}</span>
                  </div>
                  <BarraApilada titulo="Volumen por estado" unidad="u." segmentos={segmentosDeVolumen(p.unidadesPorEstado)} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** 7. Estado logístico — grid 2x2 de chips de color (solo comprador/admin) */
function MobileLogisticaCard({ statsLogistica, onVerLogistica }) {
  const { ref, isInView } = useInView({ threshold: 0.1 });
  
  const animatedTotal = useCountUp(statsLogistica.total, 1200, isInView);
  const animatedTransito = useCountUp(statsLogistica.enTransito, 1200, isInView);
  const animatedAduana = useCountUp(statsLogistica.enAduana, 1200, isInView);
  const animatedEntregadas = useCountUp(statsLogistica.entregadas, 1200, isInView);

  return (
    <div ref={ref}>
      <div className={`surface p-5 transition-all duration-700 ease-out transform ${isInView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 tracking-tight">Estado Logístico</h2>
            <p className="text-[11px] text-slate-400 font-medium">Órdenes de Compra (OCs)</p>
          </div>
          <div className="w-8 h-8 rounded-xl bg-slate-100/80 text-slate-500 flex items-center justify-center shrink-0">
            <Truck size={15} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <StatChip icon={Package} iconBg="bg-slate-100" iconColor="text-slate-600" value={Math.round(animatedTotal)} label="Total OCs" />
          <StatChip icon={Truck} iconBg="bg-amber-50" iconColor="text-amber-600" value={Math.round(animatedTransito)} label="En tránsito" />
          <StatChip icon={Clock} iconBg="bg-sky-50" iconColor="text-sky-600" value={Math.round(animatedAduana)} label="En aduana" />
          <StatChip icon={CheckCircle2} iconBg="bg-emerald-50" iconColor="text-emerald-600" value={Math.round(animatedEntregadas)} label="Entregadas" />
        </div>

        <button
          type="button"
          onClick={onVerLogistica}
          className="mt-3 w-full py-2.5 rounded-xl bg-slate-50 text-slate-700 border border-slate-200/80 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
        >
          Ir a panel logístico <ArrowUpRight size={13} />
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
   COMPONENTE PRINCIPAL MOBILE
   Recibe los datos YA CALCULADOS por tu componente de escritorio
   (metricas, statsVendedores, topClientes, topProductos, statsLogistica, theme)
   para no duplicar toda la lógica de useMemo/filtrado.
   ========================================================================== */

export const AnalisisEstadisticasMobile = ({
  theme,
  // eslint-disable-next-line no-unused-vars
  role,
  periodo,
  setPeriodo,
  fechaInicio,
  fechaFin,
  onEditarRango,
  metricas,
  vendedorFilter = '',
  statsVendedores = [],
  topClientes = [],
  topProductos = [],
  statsLogistica,
  puedeVerLogistica,
  formatearDinero,
  navigate,
  resetPage,
  FiltrosComponent
}) => {
  const maxVendedoresTotal = statsVendedores[0]?.total || 1;
  const vendedoresRows = statsVendedores.slice(0, 5).map((v, idx) => {
    return {
      initials: v.nombre[0] || 'V',
      title: v.nombre,
      subtitle: `${v.total} ${pluralizar(v.total, 'solicitud', 'solicitudes')} · ${v.cotizadas} cotizadas`,
      badgeValue: `${formatearConversion(v.conversion)} conv`,
      badgeTono: v.conversion === null || v.conversion === undefined ? 'suave' : 'neutral',
      conversion: v.conversion,
      tituloConversion: describirConversionEntidad(v),
      index: idx,
      total: v.total,
      pedidos: v.pedidos,
      maxTotal: maxVendedoresTotal,
      onClick: () => navigate(`/analisis/vendedor/${encodeURIComponent(v.nombre)}`)
    };
  });

  const maxClientesTotal = topClientes[0]?.total || 1;
  const clientesRows = topClientes.slice(0, 5).map((c, idx) => {
    return {
      initials: c.cliente[0] || 'C',
      title: c.cliente,
      subtitle: `${c.total} ${pluralizar(c.total, 'solicitud', 'solicitudes')}`,
      badgeValue: `${formatearConversion(c.conversion)} conv`,
      badgeTono: c.conversion === null || c.conversion === undefined ? 'suave' : 'neutral',
      conversion: c.conversion,
      tituloConversion: describirConversionEntidad(c),
      index: idx,
      total: c.total,
      pedidos: c.pedidos,
      maxTotal: maxClientesTotal,
      onClick: () => navigate(`/analisis/cliente/${encodeURIComponent(c.cliente)}`)
    };
  });

  const mostrarKpisLegacy = false;

  return (
    <PageContainer className="animate-in fade-in duration-500 pb-12 space-y-4">
      {/* CABECERA (Solo saludo y rol) */}
      <PageHeader
        title="Analítica"
        subtitle="Resumen de operaciones"
        statusChip={<Etiqueta dominio="rol" valor={theme.key}>{theme.label}</Etiqueta>}
      />

      {/* SELECTOR DE PERÍODO */}
      <div>
        <MobilePeriodStrip periodo={periodo} setPeriodo={setPeriodo} onChange={resetPage} />
        {periodo === 'custom' && <EtiquetaFechasRango desde={fechaInicio} hasta={fechaFin} onEditar={onEditarRango} className="mt-1" />}
      </div>

      {/* BARRA DE FILTROS (INYECTADA DESDE DESKTOP) */}
      {FiltrosComponent && FiltrosComponent}

      {/* HERO: CONVERSIÓN */}
      {mostrarKpisLegacy && (<MobileHeroCard
        theme={theme}
        metricas={metricas}
        formatearDinero={formatearDinero}
        onVerPedidos={() => navigate('/analisis/solicitudes/pedidos')}
      />)}

      <MetricasRotativas metricas={metricas} vendedorFilter={vendedorFilter} formatearDinero={formatearDinero} compact showChart />

      {/* TIEMPOS OPERATIVOS */}
      {mostrarKpisLegacy && <MobileTiemposRow metricas={metricas} />}

      {/* FLUJO DE ESTADOS */}
      <MobileFlujoCard theme={theme} metricas={metricas} onVerTodas={() => navigate('/analisis/solicitudes/todas')} onVerEstado={(tipo) => navigate(`/analisis/solicitudes/${tipo}`)} />

      {/* TOP VENDEDORES */}
      <MobileTopListCard
        title="Rendimiento por Vendedor"
        subtitle="Actividad y conversión"
        icon={Users}
        items={vendedoresRows}
        emptyText="No hay datos para mostrar"
        onVerTodos={() => navigate('/analisis/vendedores')}
      />

      {/* TOP CLIENTES */}
      <MobileTopListCard
        title="Top Clientes"
        subtitle="Mayor volumen de solicitudes"
        icon={Users}
        items={clientesRows}
        emptyText="No hay clientes en el período"
        onVerTodos={() => navigate('/analisis/clientes')}
      />

      {/* TOP PRODUCTOS */}
      <MobileProductosScroll
        productos={topProductos}
        onSelect={(p) => navigate(`/analisis/producto/${encodeURIComponent(p.desc)}`)}
        onVerTodos={() => navigate('/analisis/productos')}
      />

      {/* LOGÍSTICA */}
      {puedeVerLogistica && (
        <MobileLogisticaCard statsLogistica={statsLogistica} onVerLogistica={() => navigate('/analisis/logistica')} />
      )}
    </PageContainer>
  );
};

export default AnalisisEstadisticasMobile;
