/**
 * Filtro "Resultado" del dashboard y del Directorio de productos (F8d, commit 10). Los dos leen la misma clave de sesión (`analisis_resultado_filter`) y filtran con
 * la misma función: el resultado de cada solicitud se calcula al vuelo con `resultadoSolicitud` (los ítems y `estadoFinalItem`), el mismo de los Historiales y de
 * la columna "Resultado" de la lista de solicitudes. NO lee el campo guardado `s.resultado` (de Firestore, puede estar desfasado) ni usa `clasificarSolicitud`.
 * Las siete opciones (Ganada, Ganada parcial, En curso, Venta perdida, Rechazada, Anulada y Sin ítems) y sus etiquetas salen del mismo catálogo de etiquetas
 * (dominio "resultado") que la columna de la lista. Los dashboards de Compras y Vendedor conservan su vocabulario propio.
 */
import { useEffect } from 'react';
import { useSessionState } from '../../../hooks/usePersistedState';
import { RESULTADO_SOLICITUD, resultadoSolicitud } from '../../../utils/resultadoSolicitud';
import { resolverEtiqueta } from '../../../utils/etiquetas';
import { claveResultadoSolicitud } from './claveResultadoSolicitud';

export const CLAVE_FILTRO_RESULTADO = 'analisis_resultado_filter';

/** Los siete resultados válidos, en el orden de `RESULTADO_SOLICITUD`. */
export const RESULTADOS_FILTRO = Object.values(RESULTADO_SOLICITUD);

/** Texto de un resultado, del catálogo de etiquetas (el mismo de la columna "Resultado" de la lista). */
export const etiquetaResultado = (resultado) => resolverEtiqueta('resultado', claveResultadoSolicitud(resultado)).texto;

/** Opciones del selector: `{ value, label }` para cada resultado válido. */
export const OPCIONES_RESULTADO = RESULTADOS_FILTRO.map((resultado) => ({ value: resultado, label: etiquetaResultado(resultado) }));

/** ¿Es un valor válido del filtro? Un valor viejo ("completo", "parcial"...) o cualquier otro texto no lo es. */
export const esResultadoValido = (valor) => RESULTADOS_FILTRO.includes(valor);

/** ¿La solicitud pasa el filtro? Sin filtro, siempre. Calcula `resultadoSolicitud` una sola vez por solicitud. */
export const coincideResultado = (solicitud, filtro) => !filtro || resultadoSolicitud(solicitud).resultado === filtro;

/**
 * Estado de sesión del filtro con el vocabulario nuevo. Devuelve `[valorEfectivo, setValor]`: un valor guardado que no está entre los siete (por ejemplo uno del
 * vocabulario anterior) se ve y se aplica como "" (Todos) y se limpia de la sesión al cargar. La validez no depende de los datos, así que mientras la vista
 * carga no se pierde un valor válido.
 */
export function useFiltroResultado() {
  const [guardado, setGuardado] = useSessionState(CLAVE_FILTRO_RESULTADO, '');
  const valido = esResultadoValido(guardado);
  useEffect(() => {
    if (guardado && !valido) setGuardado('');
  }, [guardado, valido, setGuardado]);
  return [valido ? guardado : '', setGuardado];
}
