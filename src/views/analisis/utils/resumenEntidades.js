/**
 * Resumen por entidad (cliente o vendedor) para los Directorios y las tablas del dashboard (F8d, commit 2). Es `resumirLineas` con la entidad como clave
 * más las solicitudes ganadas y parciales de cada una (`resumirGanadas`, el mismo cálculo de los Historiales). No decide ningún estado: el de cada ítem
 * sale de `estadoFinalItem` (a través de `resumirLineas`) y el de cada solicitud, de `resultadoSolicitud` (a través de `resumirGanadas`).
 *
 * El llamador filtra las solicitudes (período, vendedor, cliente...) y estas funciones solo agrupan y cuentan. Una solicitud sin lista de ítems o con la lista
 * vacía no cuenta en nada (el Historial la muestra como una fila de relleno que tampoco cuenta), igual que `resumirProductos`. Las definiciones están en
 * docs/metricas.md (secciones 3, 4 y 5). Lo usa el Directorio de Clientes (F8d, commit 3).
 */
import { resumirGanadas } from '../../../utils/resultadoSolicitud';
import { ESTADO_FINAL, estadoFinalItem } from '../../../utils/estadoFinalItem';
import { normalizarBusqueda } from '../../../utils/normalizers';
import { describirConversion, resumirLineas } from './resumenProductos';

/** Nombre con el que se muestra un cliente: el de la solicitud, sin espacios sobrantes (`Consumidor Final` si falta o está en blanco). */
export const nombreCliente = (solicitud) => (solicitud?.cliente || '').trim() || 'Consumidor Final';

/**
 * Clave del cliente de una solicitud: el nombre normalizado con `normalizarBusqueda`, el mismo del Directorio de Clientes y del Historial de Cliente
 * (minúsculas, sin tildes, signos ni espacios). Un cliente que falta o está en blanco es "Consumidor Final", así que da una sola clave en los dos casos.
 */
export const claveCliente = (solicitud) => normalizarBusqueda(nombreCliente(solicitud));

/** Nombre con el que se muestra un vendedor: el de la solicitud, sin espacios sobrantes (`Sin asignar` si falta o está en blanco). */
export const nombreVendedor = (solicitud) => (solicitud?.vendedorNombre || '').trim() || 'Sin asignar';

const CLAVE_SIN_ASIGNAR = normalizarBusqueda('Sin asignar');

/**
 * Clave del vendedor de una solicitud: el nombre normalizado con `normalizarBusqueda`, la misma comparación con la que el Historial de Vendedor decide
 * qué solicitudes son de un vendedor (minúsculas, sin tildes, signos ni espacios), así que "Ana Martínez" y "ana martinez" son uno solo. Un nombre que
 * falta, está en blanco o solo trae signos cae en "Sin asignar" para no perder la solicitud. Ni el correo ni el id agrupan (F8d, commit 4, opción B).
 */
export const claveVendedor = (solicitud) => normalizarBusqueda(nombreVendedor(solicitud)) || CLAVE_SIN_ASIGNAR;

/**
 * Los campos de conversión de un resumen de `resumirEntidades` que las listas copian a sus filas (`ganadas`, `cerrados`, `abiertos`, `conversion`,
 * `solicitudesGanadas` y `solicitudesParciales`). Una entidad sin resumen (todas sus solicitudes sin ítems) queda en ceros y con conversión `null` ("—").
 */
export const camposConversionEntidad = (resumen) => ({
  ganadas: resumen?.ganadas ?? 0,
  cerrados: resumen?.cerrados ?? 0,
  abiertos: resumen?.abiertos ?? 0,
  conversion: resumen ? resumen.conversion : null,
  solicitudesGanadas: resumen?.solicitudesGanadas ?? 0,
  solicitudesParciales: resumen?.solicitudesParciales ?? 0
});

/** Texto de la cabecera "Ganadas" de los Directorios (solicitudes, no ítems). */
export const TITULO_GANADAS = 'Solicitudes con todos sus ítems ganados; "+N parc." son solicitudes con ítems ganados y otros sin ganar';
/** Texto de la cabecera "Conversión" de los Directorios. */
export const TITULO_CONVERSION = 'Ítems ganados ÷ ítems cerrados (ganados, ventas perdidas, rechazos y anulaciones); los ítems abiertos no cuentan';

/**
 * Agrupa las solicitudes por entidad y devuelve un resumen por entidad, sin ordenar y en el orden en que aparece cada una.
 *
 * @param {Array<object>} solicitudes Solicitudes ya filtradas (con `productos`).
 * @param {(solicitud: object) => string} claveDe Clave de la entidad de una solicitud; una clave vacía descarta la solicitud.
 * @param {{ nombreDe?: (solicitud: object) => string }} [opciones] `nombreDe` da el nombre para mostrar; si una entidad tiene varios, queda el más largo
 *   (como el Directorio de Clientes). Sin `nombreDe`, el nombre es la clave.
 * @returns {Array<object>} Un objeto por entidad: todo lo que da `resumirLineas` (`items` por estado final, `ganadas`, `cerrados`, `abiertos`,
 *   `ventasPerdidas`, `rechazos`, `anulaciones`, `conversion` ‒ `null` sin cerrados ‒, `volumen`, `unidades`, `datosARevisar`...) sin `desc`, y además
 *   `clave`, `nombre`, `totalSolicitudes` (solicitudes con al menos un ítem), `solicitudesGanadas` y `solicitudesParciales`.
 */
export function resumirEntidades(solicitudes, claveDe, { nombreDe } = {}) {
  const lista = Array.isArray(solicitudes) ? solicitudes : [];
  const lineas = [];
  const solicitudesPorEntidad = new Map();
  const nombres = new Map();

  lista.forEach((solicitud, indiceSolicitud) => {
    if (!solicitud || !Array.isArray(solicitud.productos) || solicitud.productos.length === 0) return;
    const clave = claveDe(solicitud);
    if (!clave) return;
    if (!solicitudesPorEntidad.has(clave)) solicitudesPorEntidad.set(clave, []);
    solicitudesPorEntidad.get(clave).push(solicitud);
    if (nombreDe) {
      const nombre = nombreDe(solicitud);
      if (nombre && (!nombres.has(clave) || nombre.length > nombres.get(clave).length)) nombres.set(clave, nombre);
    }
    solicitud.productos.forEach((item, indiceItem) => lineas.push({ solicitud, item, indiceSolicitud, indiceItem }));
  });

  return resumirLineas(lineas, { clave: (_item, solicitud) => claveDe(solicitud) }).map(({ desc: clave, ...resumen }) => {
    const { ganadas, parciales } = resumirGanadas(solicitudesPorEntidad.get(clave));
    return {
      ...resumen,
      clave,
      nombre: nombres.get(clave) ?? clave,
      totalSolicitudes: resumen.vecesSolicitadas,
      solicitudesGanadas: ganadas,
      solicitudesParciales: parciales
    };
  });
}


/**
 * Montos de una solicitud para los Directorios: `total` (volumen estimado, todos los ítems con precio) y `pedidos` (solo los ítems cuyo estado final es
 * Ganado, o sea, los de un pedido confirmado: un ítem de venta perdida, rechazado o cancelado dentro de un Pedido guardado, o un pedido aprobado sin
 * notificar, no suman). La fórmula de precio es la de los Directorios desde siempre: `precioUnitario`, si no `precio`, si no `subtotal` ÷ cantidad,
 * si no `fob`; se deja igual a propósito (docs/metricas.md, sección 7, la documenta como diferencia conocida con el dashboard y los Historiales).
 */
export function montosDeSolicitud(solicitud) {
  const montos = { total: 0, pedidos: 0 };
  (Array.isArray(solicitud?.productos) ? solicitud.productos : []).forEach((p) => {
    const cant = Number(p.cant || 1);
    const fob = Number(p.fob || 0);
    let unitario = Number(p.precioUnitario || p.precio || 0);
    if (!unitario && p.subtotal && cant > 0) unitario = Number(p.subtotal) / cant;
    if (!unitario && fob > 0) unitario = fob;
    if (unitario > 0) montos.total += unitario * cant;
    if (estadoFinalItem(solicitud, p) === ESTADO_FINAL.GANADO) montos.pedidos += unitario * cant;
  });
  return montos;
}

/** "N ítems abiertos no cuentan" (singular: "1 ítem abierto no cuenta"); vacío sin abiertos. Es el mismo texto de `TarjetaConversion` (una prueba los cruza). */
export const textoItemsAbiertos = (n) => (n > 0 ? `${n.toLocaleString()} ${n === 1 ? 'ítem abierto no cuenta' : 'ítems abiertos no cuentan'}` : '');

/**
 * `title` de la conversión de una entidad: el mismo texto del Historial ("Conversión 43,9 %: 29 ítems ganados de 66 cerrados (16 solicitudes ganadas + 2
 * parciales)") y, si hay ítems abiertos, ". N ítems abiertos no cuentan". Sin ítems cerrados no hay porcentaje.
 */
export function describirConversionEntidad(entidad) {
  const { solicitudesGanadas: g = 0, solicitudesParciales: p = 0, abiertos = 0 } = entidad || {};
  const base = `${describirConversion(entidad)} (${g} ${g === 1 ? 'solicitud ganada' : 'solicitudes ganadas'} + ${p} ${p === 1 ? 'parcial' : 'parciales'})`;
  const textoAbiertos = textoItemsAbiertos(abiertos);
  return textoAbiertos ? `${base}. ${textoAbiertos}` : base;
}
