/**
 * Resumen por entidad (cliente o vendedor) para los Directorios y las tablas del dashboard (F8d, commit 2). Es `resumirLineas` con la entidad como clave
 * más las solicitudes ganadas y parciales de cada una (`resumirGanadas`, el mismo cálculo de los Historiales). No decide ningún estado: el de cada ítem
 * sale de `estadoFinalItem` (a través de `resumirLineas`) y el de cada solicitud, de `resultadoSolicitud` (a través de `resumirGanadas`).
 *
 * El llamador filtra las solicitudes (período, vendedor, cliente...) y estas funciones solo agrupan y cuentan. Una solicitud sin lista de ítems o con la lista
 * vacía no cuenta en nada (el Historial la muestra como una fila de relleno que tampoco cuenta), igual que `resumirProductos`. Las definiciones están en
 * docs/metricas.md (secciones 3, 4 y 5). Ninguna pantalla lo usa todavía.
 */
import { resumirGanadas } from '../../../utils/resultadoSolicitud';
import { normalizarBusqueda } from '../../../utils/normalizers';
import { resumirLineas } from './resumenProductos';

/** Nombre con el que se muestra un cliente: el de la solicitud, sin espacios sobrantes (`Consumidor Final` si falta o está en blanco). */
export const nombreCliente = (solicitud) => (solicitud?.cliente || '').trim() || 'Consumidor Final';

/**
 * Clave del cliente de una solicitud: el nombre normalizado con `normalizarBusqueda`, el mismo del Directorio de Clientes y del Historial de Cliente
 * (minúsculas, sin tildes, signos ni espacios). Un cliente que falta o está en blanco es "Consumidor Final", así que da una sola clave en los dos casos.
 */
export const claveCliente = (solicitud) => normalizarBusqueda(nombreCliente(solicitud));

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

