/**
 * Ventas perdidas y rechazos por ítem con la regla única (F8d, commit 7): un ítem es venta perdida o rechazo según `estadoFinalItem`, la misma regla de los
 * Directorios, los Historiales y la conversión. La fila "Ventas Perdidas / Rechazos" del dashboard, la pestaña "Ventas perdidas / rechazos" de la lista de
 * solicitudes y las tarjetas del KPI rotativo leen de aquí, así que no pueden divergir. Reemplaza a `obtenerDecisionItem` y `contarDecisiones` en esos lugares;
 * esas dos siguen sirviendo a las anulaciones, al tiempo de venta perdida y a los Historiales (otras fases).
 *
 * Diferencia con la regla anterior: la bandera de venta perdida o de rechazo en la raíz de la solicitud (`motivoVentaPerdida`, `estado`) ya no convierte en
 * decisión a todos sus ítems; cuenta el estado de cada ítem (`estadoItem` y los motivos del propio ítem). Un ítem de pedido aprobado sin notificar no cuenta.
 */
import { ESTADO_FINAL, estadoFinalItem } from '../../../utils/estadoFinalItem';

/** 'Venta Perdida' | 'Rechazo' según el estado final del ítem, o `null` si no es ninguna de las dos. */
export const decisionPerdidaItem = (solicitud, item) => {
  const estado = estadoFinalItem(solicitud, item);
  if (estado === ESTADO_FINAL.VENTA_PERDIDA) return 'Venta Perdida';
  if (estado === ESTADO_FINAL.RECHAZO) return 'Rechazo';
  return null;
};

/** Ítems de una solicitud que son venta perdida o rechazo (con la regla única). */
export const itemsPerdidos = (solicitud) => (
  Array.isArray(solicitud?.productos) ? solicitud.productos.filter((item) => decisionPerdidaItem(solicitud, item) !== null) : []
);

/** `{ ventasPerdidas, rechazos }` de una solicitud, en ítems. */
export const contarPerdidas = (solicitud) => (
  (Array.isArray(solicitud?.productos) ? solicitud.productos : []).reduce((acc, item) => {
    const decision = decisionPerdidaItem(solicitud, item);
    if (decision === 'Venta Perdida') acc.ventasPerdidas += 1;
    if (decision === 'Rechazo') acc.rechazos += 1;
    return acc;
  }, { ventasPerdidas: 0, rechazos: 0 })
);

/** ¿La solicitud tiene al menos un ítem en venta perdida o rechazo? Es la regla de la pestaña "Ventas perdidas / rechazos". */
export const tienePerdida = (solicitud) => itemsPerdidos(solicitud).length > 0;

/** "N ítems en M solicitudes" (singular: "1 ítem en 1 solicitud"): el subtexto de la fila "Ventas Perdidas / Rechazos". */
export const textoItemsEnSolicitudes = (items, solicitudes) => (
  `${Number(items || 0).toLocaleString()} ${items === 1 ? 'ítem' : 'ítems'} en ${Number(solicitudes || 0).toLocaleString()} ${solicitudes === 1 ? 'solicitud' : 'solicitudes'}`
);
