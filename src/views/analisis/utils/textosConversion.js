/**
 * Textos de la Conversión y de la Incidencia comercial del dashboard de Análisis (F8d, commit 6). Las dos son por ítems y comparten el denominador: los ítems
 * cerrados (Ganado, Venta perdida, Rechazo y Anulado, según `estadoFinalItem`); los ítems abiertos no cuentan. `AnalisisEstadisticas` calcula las cifras
 * (`metricas.itemsGanados`, `itemsCerrados`, `itemsAbiertos`, `itemsVentaPerdida`, `tasaConversion` y `tasaVentaPerdida`, estas dos `null` sin ítems cerrados)
 * y el KPI de las dos vistas, el anillo móvil y el Excel resumen usan estos textos.
 */
import { textoItemsAbiertos } from './resumenEntidades';

const decimalEs = (n) => String(Math.round(Number(n) * 10) / 10).replace('.', ',');
const unidad = (n, singular, plural) => (n === 1 ? singular : plural);

/** Subtexto visible de los dos KPI: "N de M ítems cerrados" (singular: "1 de 1 ítem cerrado"). */
export const subtextoItemsCerrados = (cantidad, cerrados) => `${Number(cantidad || 0).toLocaleString()} de ${Number(cerrados || 0).toLocaleString()} ${unidad(cerrados, 'ítem cerrado', 'ítems cerrados')}`;

/** Subtexto corto del anillo móvil: "N de M cerrados" (el texto largo no cabe dentro del anillo con cifras de tres dígitos; "ítems" va en el title). */
export const subtextoCerradosCorto = (cantidad, cerrados) => `${Number(cantidad || 0).toLocaleString()} de ${Number(cerrados || 0).toLocaleString()} ${unidad(cerrados, 'cerrado', 'cerrados')}`;

/** Fórmula de la Conversión, para el tooltip. */
export const FORMULA_CONVERSION = 'Ítems ganados ÷ ítems cerrados (ganados, ventas perdidas, rechazos y anulaciones) × 100; los ítems abiertos no cuentan';

/** Fórmula de la Incidencia comercial, para el tooltip. */
export const FORMULA_INCIDENCIA = 'Ítems en venta perdida ÷ ítems cerrados (ganados, ventas perdidas, rechazos y anulaciones) × 100; los ítems abiertos no cuentan';

/** `title` del KPI de Conversión: el porcentaje con sus ítems y, si hay ítems abiertos, ". N ítems abiertos no cuentan". Sin cerrados no hay porcentaje. */
export const describirConversionKpi = (metricas) => {
  const { tasaConversion = null, itemsGanados = 0, itemsCerrados = 0, itemsAbiertos = 0 } = metricas || {};
  const base = tasaConversion === null || itemsCerrados <= 0
    ? 'Sin ítems cerrados: no hay conversión'
    : `Conversión ${decimalEs(tasaConversion)} %: ${itemsGanados} ${unidad(itemsGanados, 'ítem ganado', 'ítems ganados')} de ${itemsCerrados} ${unidad(itemsCerrados, 'cerrado', 'cerrados')}`;
  const abiertos = textoItemsAbiertos(itemsAbiertos);
  return `${base}. ${FORMULA_CONVERSION}${abiertos ? `. ${abiertos}` : ''}`;
};

/** `title` del KPI de Incidencia comercial: el porcentaje con sus ítems y, si hay ítems abiertos, ". N ítems abiertos no cuentan". Sin cerrados no hay porcentaje. */
export const describirIncidenciaKpi = (metricas) => {
  const { tasaVentaPerdida = null, itemsVentaPerdida = 0, itemsCerrados = 0, itemsAbiertos = 0 } = metricas || {};
  const base = tasaVentaPerdida === null || itemsCerrados <= 0
    ? 'Sin ítems cerrados: no hay incidencia comercial'
    : `Incidencia comercial ${decimalEs(tasaVentaPerdida)} %: ${itemsVentaPerdida} ${unidad(itemsVentaPerdida, 'ítem en venta perdida', 'ítems en venta perdida')} de ${itemsCerrados} ${unidad(itemsCerrados, 'cerrado', 'cerrados')}`;
  const abiertos = textoItemsAbiertos(itemsAbiertos);
  return `${base}. ${FORMULA_INCIDENCIA}${abiertos ? `. ${abiertos}` : ''}`;
};
