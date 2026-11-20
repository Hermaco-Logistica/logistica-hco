import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./comun', () => ({
  crearHojaHermaco: vi.fn((opciones) => opciones),
  descargarLibro: vi.fn(),
  cargarXLSX: vi.fn(async () => ({ utils: { book_new: () => ({}), book_append_sheet: vi.fn() } }))
}));

import { exportarResumenGeneralExcel } from './reporteResumenGeneral';
import { crearHojaHermaco } from './comun';

/**
 * Hoja "Resumen General" del Excel de Análisis (F8d, commit 6): la conversión y la incidencia comercial salen de `metricas` (los mismos datos del KPI del
 * dashboard), por ítems: ganados ÷ cerrados y ventas perdidas ÷ cerrados; sin ítems cerrados no hay porcentaje.
 */
const METRICAS = {
  total: 6, pendientes: 1, cotizadas: 2, cotizadasCompletas: 1, cotizadasParciales: 1, pedidos: 1, pedidosCompletos: 1, pedidosParciales: 1,
  tasaConversion: '50.0', tasaVentaPerdida: '25.0', itemsGanados: 2, itemsCerrados: 4, itemsAbiertos: 3, itemsVentaPerdida: 1,
  montoCotizadoTotal: 100, montoPedidoTotal: 40, tiempoCierreInfo: { textoCorto: '2 d' }, tiempoRespuestaInfo: { textoCorto: '1 d' }
};
const filas = async (metricas) => {
  crearHojaHermaco.mockClear();
  await exportarResumenGeneralExcel({ metricas, periodoLabel: 'Prueba' }, 'x');
  return crearHojaHermaco.mock.calls[0][0].rows;
};
const valorDe = (rows, texto) => rows.find((r) => r.Métrica.startsWith(texto))?.Valor;

beforeEach(() => crearHojaHermaco.mockClear());

describe('Excel resumen general: conversión e incidencia por ítems', () => {
  it('trae la conversión (50 %), la incidencia (25 %) y los ítems en que se basan', async () => {
    const rows = await filas(METRICAS);
    expect(valorDe(rows, 'Conversión (%)')).toBe('50.0%');
    expect(valorDe(rows, 'Incidencia comercial (%)')).toBe('25.0%');
    expect(valorDe(rows, 'Ítems ganados')).toBe(2);
    expect(valorDe(rows, 'Ítems en venta perdida')).toBe(1);
    expect(valorDe(rows, 'Ítems cerrados')).toBe(4);
    expect(valorDe(rows, 'Ítems abiertos')).toBe(3);
  });

  it('la etiqueta de la conversión dice la fórmula por ítems y ya no existe "Tasa de Conversión (%)"', async () => {
    const rows = await filas(METRICAS);
    expect(rows.find((r) => r.Métrica.startsWith('Conversión (%)')).Métrica).toBe('Conversión (%): ítems ganados ÷ ítems cerrados');
    expect(rows.some((r) => r.Métrica.includes('Tasa de Conversión'))).toBe(false);
    expect(rows.some((r) => /RFQ/.test(r.Métrica))).toBe(false);
  });

  it('sin ítems cerrados la conversión y la incidencia son "—", no "0%"', async () => {
    const rows = await filas({ ...METRICAS, tasaConversion: null, tasaVentaPerdida: null, itemsGanados: 0, itemsCerrados: 0, itemsVentaPerdida: 0, itemsAbiertos: 5 });
    expect(valorDe(rows, 'Conversión (%)')).toBe('—');
    expect(valorDe(rows, 'Incidencia comercial (%)')).toBe('—');
    expect(valorDe(rows, 'Ítems cerrados')).toBe(0);
    expect(valorDe(rows, 'Ítems abiertos')).toBe(5);
  });

  it('el resto de los KPI de la hoja (pedidos por solicitud, montos y tiempos) no cambia', async () => {
    const rows = await filas(METRICAS);
    expect(valorDe(rows, 'Pedidos Ganados (Total)')).toBe(1);
    expect(valorDe(rows, 'Monto en Pedidos ($)')).toBe(40);
    expect(valorDe(rows, 'Tiempo Promedio de Cierre')).toBe('2 d');
  });
});
