// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../firebase', () => ({ auth: { currentUser: { uid: 'u1', email: 'yo@hermaco.net' } }, db: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), updateDoc: vi.fn(), collection: vi.fn(), query: vi.fn(), where: vi.fn(), onSnapshot: vi.fn(() => () => {}) }));
vi.mock('../../utils/exportarExcel', () => ({ exportarMovimientosExcel: vi.fn(), exportarTodosLosMovimientosExcel: vi.fn(), extraerTodosLosMovimientos: vi.fn(() => []) }));

import { AnalisisEstadisticas as Dashboard } from './AnalisisEstadisticas';
import { reiniciarCapasParaPruebas } from '../../components/filtros/capasAtras';
import { reiniciarPopoverUnico } from '../../utils/popoverUnico';
import { reiniciarObservadorVisible } from '../../utils/observadorVisible';

/**
 * "Reporte VP" del KPI rotativo en su cara de ventas perdidas (F8d, commit 9b): promedio, en días, entre la fecha de cotización del ítem y la fecha de
 * venta perdida (numerador: suma de esos días; denominador: los ítems de venta perdida con las dos fechas y con la venta perdida igual o posterior a la
 * cotización). Un ítem de venta perdida sin alguna de las fechas no entra, como antes. Los ítems de venta perdida son los de la regla única
 * (`estadoFinalItem`), los mismos de "Ítems en venta perdida" de la misma tarjeta.
 *
 * Datos (días contados desde hoy; el ítem VP1 tarda 2 días, VP2 4 días, VP3 6 días y VP4 sin fechas):
 *  VP1 ítem Venta Perdida · VP2 ítem Cotizado con motivoVentaPerdida (objeto con fecha) · VP3 ítem Venta Perdida en una solicitud Pedido · VP4 sin fechas
 *  X1 raíz con motivoVentaPerdida y un ítem Pedido (cotizado hace 20 días, venta perdida de la raíz hace 1) → no cuenta
 *  X2 raíz con motivoVentaPerdida y un ítem Cancelado (30 días de diferencia) → es un rechazo: no cuenta
 *  X3 ítem Pedido con motivoVentaPerdida suelto (37 días de diferencia) → ganado: no cuenta
 * Con la regla única el promedio es (2 + 4 + 6) ÷ 3 = 4 días. La regla anterior contaba también X1, X2 y X3: (2 + 4 + 6 + 19 + 30 + 37) ÷ 6 = 16,3 días.
 */
const dia = (n) => new Date(Date.now() - n * 86400000);
const l = (desc, estadoItem, extra = {}) => ({ desc, marca: 'X', cant: 1, estadoItem, precio: 10, fob: 10, ...extra });
const s = (id, estado, productos, extra = {}) => ({
  id, correlativo: `RFQ-${id}`, cliente: 'Bombas del Sur', estado, vendedorNombre: 'Ana', vendedorId: 'u1', vendedorEmail: 'ana@hermaco.net', tipo: 'RFQ',
  fechaS: dia(1), fechaCreacion: dia(1), modalidad: 'Aéreo', productos, ...extra
});
const conFechas = (cot, vp) => ({ fechaCotizacion: dia(cot), fechaVentaPerdida: dia(vp) });
const VP1 = s('VP1', 'Cotizado', [l('a', 'Venta Perdida', { motivoVentaPerdida: { nombre: 'Precio' }, ...conFechas(10, 8) })]);
const VP2 = s('VP2', 'Cotizado', [l('b', 'Cotizado', { fechaCotizacion: dia(10), motivoVentaPerdida: { nombre: 'Precio', fecha: dia(6) } })]);
const VP3 = s('VP3', 'Pedido', [l('c', 'Venta Perdida', { motivoVentaPerdida: { nombre: 'Precio' }, ...conFechas(10, 4) })]);
const VP4 = s('VP4', 'Cotizado', [l('d', 'Venta Perdida', { motivoVentaPerdida: { nombre: 'Precio' } })]);
const X1 = s('X1', 'Pedido', [l('e', 'Pedido', { fechaCotizacion: dia(20) })], { motivoVentaPerdida: { nombre: 'Precio', fecha: dia(1) } });
const X2 = s('X2', 'Cotizado', [l('f', 'Cancelado', { fechaCotizacion: dia(30) })], { motivoVentaPerdida: { nombre: 'Precio', fecha: dia(0) } });
const X3 = s('X3', 'Pedido', [l('g', 'Pedido', { fechaCotizacion: dia(40), motivoVentaPerdida: { nombre: 'Precio', fecha: dia(3) } })]);
const ANTERIOR = '16.3 días'; // lo que daba la regla anterior con TODAS (medido contra el código del commit 9a)
const SOLO_VP = [VP1, VP2, VP3, VP4];
const TODAS = [VP1, VP2, VP3, VP4, X1, X2, X3];

const mm = (matches) => { window.matchMedia = () => ({ matches, addEventListener() {}, removeEventListener() {} }); };
const matchMediaOriginal = window.matchMedia;
const esperar = (ms = 80) => new Promise((r) => setTimeout(r, ms));
const montar = async (solicitudes) => {
  window.innerWidth = 1280;
  mm(false);
  render(<MemoryRouter><Dashboard role="comprador" solicitudes={solicitudes} ordenesCompra={[]} /></MemoryRouter>);
  await esperar();
  fireEvent.click(screen.getByRole('button', { name: 'Ventas perdidas' }));
  await esperar();
};
const tarjetaTiempos = () => [...document.querySelectorAll('span')].find((x) => x.textContent.trim() === 'Tiempos operativos').closest('div.rounded-xl');
const filaTiempo = (etiqueta) => [...tarjetaTiempos().querySelectorAll('div.flex.items-center.justify-between')].find((d) => d.textContent.includes(etiqueta));
const reporteVP = () => filaTiempo('Reporte VP').querySelector('span.font-mono').textContent.replace(/\s+/g, ' ').trim();
const itemsVentaPerdida = () => {
  const etiqueta = [...document.querySelectorAll('span')].find((x) => x.textContent.trim() === 'Ítems en venta perdida' && x.className.includes('uppercase'));
  return Number(etiqueta.closest('div.rounded-xl').querySelector('span.font-mono.text-xl').textContent);
};

beforeEach(() => {
  sessionStorage.clear();
  globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
});
afterEach(() => { cleanup(); reiniciarCapasParaPruebas(); reiniciarPopoverUnico(); reiniciarObservadorVisible(); sessionStorage.clear(); window.matchMedia = matchMediaOriginal; });

describe('"Reporte VP": tiempo de venta perdida con la regla única', () => {
  it('solo cuentan los ítems de venta perdida con las dos fechas: (2 + 4 + 6) ÷ 3 = 4 días', async () => {
    await montar(SOLO_VP);
    expect(reporteVP()).toBe('4.0 días');
  });

  it('la bandera de la raíz con un ítem Pedido, un ítem Cancelado con esa bandera y un ítem Ganado con motivo suelto no cambian el promedio', async () => {
    await montar(TODAS);
    expect(reporteVP()).toBe('4.0 días');
  });

  it('con los mismos datos la regla anterior daba 16,3 días y ahora da 4 días', async () => {
    await montar(TODAS);
    expect(reporteVP()).not.toBe(ANTERIOR);
    expect(reporteVP()).toBe('4.0 días');
  });

  it('cada distractor por separado deja el promedio en 4 días', async () => {
    for (const distractor of [X1, X2, X3]) {
      await montar([...SOLO_VP, distractor]);
      expect(reporteVP()).toBe('4.0 días');
      cleanup();
    }
  });

  it('un ítem de venta perdida sin fechas no entra ni cambia el promedio; sin ningún ítem con fechas muestra "---"', async () => {
    await montar([VP4]);
    expect(reporteVP()).toBe('---');
  });

  it('la cantidad de ítems del promedio es la de "Ítems en venta perdida" de la misma tarjeta, con los mismos filtros (3 con fechas de 4)', async () => {
    await montar(TODAS);
    expect(itemsVentaPerdida()).toBe(4); // VP1, VP2, VP3 y VP4; los distractores no cuentan
    // Con fechas en los cuatro, el promedio es el de los cuatro: (2 + 4 + 6 + 8) ÷ 4 = 5 días
    cleanup();
    const VP4_CON_FECHAS = s('VP4', 'Cotizado', [l('d', 'Venta Perdida', { motivoVentaPerdida: { nombre: 'Precio' }, ...conFechas(10, 2) })]);
    await montar([VP1, VP2, VP3, VP4_CON_FECHAS, X1, X2, X3]);
    expect(itemsVentaPerdida()).toBe(4);
    expect(reporteVP()).toBe('5.0 días');
  });

  it('con el filtro de vendedor del dashboard, el promedio y el contador siguen la misma selección', async () => {
    sessionStorage.setItem('analisis_vendedor_filter', JSON.stringify('Ana'));
    const OTRO = s('O', 'Cotizado', [l('h', 'Venta Perdida', { motivoVentaPerdida: { nombre: 'Precio' }, ...conFechas(100, 0) })], { vendedorNombre: 'Luis', vendedorId: 'u2' });
    await montar([...TODAS, OTRO]);
    expect(itemsVentaPerdida()).toBe(4);
    expect(reporteVP()).toBe('4.0 días');
  });
});
