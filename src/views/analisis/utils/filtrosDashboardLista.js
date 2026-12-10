/**
 * Filtros del dashboard que la lista de solicitudes también aplica (F8d, commit 12): "Resultado" (clave de sesión `analisis_resultado_filter`) y "Seguimiento"
 * (clave `analisis_seguimiento_filter`, el filtro "En seguimiento" del dashboard). La lista y el dashboard usan las mismas funciones: `coincideResultado`
 * (el resultado se calcula con `resultadoSolicitud`, nunca con el `s.resultado` guardado) y `coincideSeguimiento` (la fase de seguimiento de la solicitud).
 * Los filtros de período, vendedor y cliente ya los aplicaba la lista por su cuenta.
 */
import { useCallback, useEffect } from 'react';
import { useSessionState } from '../../../hooks/usePersistedState';
import { FASES_SEGUIMIENTO, obtenerFaseSolicitudCacheada } from '../../../utils/faseSeguimiento';
import { coincideResultado, etiquetaResultado, useFiltroResultado } from './filtroResultado';

export const CLAVE_FILTRO_SEGUIMIENTO = 'analisis_seguimiento_filter';

/** Opciones del selector "Seguimiento" del dashboard: "En seguimiento (todas)" y una por fase. */
export const OPCIONES_SEGUIMIENTO = [
  { value: 'todas', label: 'En seguimiento (todas)' },
  ...Object.entries(FASES_SEGUIMIENTO).map(([fase, datos]) => ({ value: fase, label: datos.etiqueta }))
];

/** ¿Es un valor válido del filtro? "todas" o una fase conocida; cualquier otro texto (un valor viejo) no lo es. */
export const esSeguimientoValido = (valor) => OPCIONES_SEGUIMIENTO.some((opcion) => opcion.value === valor);

/** Texto de un valor del filtro de seguimiento, como lo muestra el selector del dashboard. */
export const etiquetaSeguimiento = (valor) => OPCIONES_SEGUIMIENTO.find((opcion) => opcion.value === valor)?.label ?? '';

/** ¿La solicitud pasa el filtro de seguimiento? Sin filtro, siempre; "todas" pide cualquier fase; otro valor pide esa fase. */
export const coincideSeguimiento = (solicitud, filtro) => {
  if (!filtro) return true;
  const fase = obtenerFaseSolicitudCacheada(solicitud);
  if (filtro === 'todas') return Boolean(fase);
  return fase?.fase === filtro;
};

/** Aplica los filtros del dashboard a una lista de solicitudes. Sin ningún filtro devuelve la misma lista. */
export const aplicarFiltrosDashboard = (solicitudes, { resultado = '', seguimiento = '' } = {}) => {
  if (!resultado && !seguimiento) return solicitudes;
  return solicitudes.filter((s) => coincideResultado(s, resultado) && coincideSeguimiento(s, seguimiento));
};

/** Textos de los filtros activos, tal como se leen en el dashboard ("Resultado: Ganada", "Seguimiento: Vencidas"). Vacío si no hay ninguno. */
export const textosFiltrosDashboard = ({ resultado = '', seguimiento = '' } = {}) => {
  const textos = [];
  if (resultado) textos.push(`Resultado: ${etiquetaResultado(resultado)}`);
  if (seguimiento) textos.push(`Seguimiento: ${etiquetaSeguimiento(seguimiento)}`);
  return textos;
};

/**
 * Estado de sesión del filtro de seguimiento. Un valor guardado que ya no es válido se ve y se aplica como "" y se limpia de la sesión al cargar, como el filtro
 * "Resultado" (`useFiltroResultado`).
 */
export function useFiltroSeguimiento() {
  const [guardado, setGuardado] = useSessionState(CLAVE_FILTRO_SEGUIMIENTO, '');
  const valido = esSeguimientoValido(guardado);
  useEffect(() => {
    if (guardado && !valido) setGuardado('');
  }, [guardado, valido, setGuardado]);
  return [valido ? guardado : '', setGuardado];
}

/** Los dos filtros del dashboard para la lista: valores efectivos, lista de textos activos y `quitar` (limpia los dos de la sesión). */
export function useFiltrosDashboard() {
  const [resultado, setResultado] = useFiltroResultado();
  const [seguimiento, setSeguimiento] = useFiltroSeguimiento();
  const quitar = useCallback(() => {
    setResultado('');
    setSeguimiento('');
  }, [setResultado, setSeguimiento]);
  return { resultado, seguimiento, textos: textosFiltrosDashboard({ resultado, seguimiento }), quitar };
}
