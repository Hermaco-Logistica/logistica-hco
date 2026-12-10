// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../firebase', () => ({ auth: { currentUser: { uid: 'u1', email: 'yo@hermaco.net' } }, db: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), updateDoc: vi.fn(), collection: vi.fn(), query: vi.fn(), where: vi.fn(), onSnapshot: vi.fn(() => () => {}) }));
vi.mock('../../utils/exportarExcel', () => ({ exportarMovimientosExcel: vi.fn(), exportarTodosLosMovimientosExcel: vi.fn(), extraerTodosLosMovimientos: vi.fn(() => []) }));

import { AnalisisEstadisticas as Dashboard } from './AnalisisEstadisticas';
import { DetalleClientesAnalisis as DirectorioClientes } from './DetalleClientesAnalisis';
import { reiniciarCapasParaPruebas } from '../../components/filtros/capasAtras';
import { reiniciarPopoverUnico } from '../../utils/popoverUnico';
import { reiniciarObservadorVisible } from '../../utils/observadorVisible';
import { PED_0020 } from '../../utils/casosMetricas.fixtures';

/**
 * KPI "Conversión a pedido" e "Incidencia comercial" del dashboard de Análisis (F8d, commit 6): los dos son por ítems y comparten el denominador (ítems
 * cerrados = ganados + ventas perdidas + rechazos + anulados; los abiertos no cuentan). Antes la conversión era pedidos ÷ solicitudes cotizadas (por solicitud
 * y por estado derivado) y la incidencia, solicitudes con alguna venta perdida ÷ todas las solicitudes. ANTERIOR guarda lo que daba el código anterior con los
 * mismos datos (medido corriendo esta prueba contra él) para contrastar.
 *
 * Datos (precio 10 por unidad): RFQ-1 Pedido con 2 ítems ganados · RFQ-2 con 1 venta perdida · RFQ-3 con 1 ítem anulado →
 * 2 ganados, 1 venta perdida y 1 anulado: 4 cerrados, conversión 50 % (2 de 4) e incidencia 25 % (1 de 4). No es 66,7 %: el anulado es un ítem cerrado.
 */
const dia = (n) => new Date(Date.now() - n * 86400000);
const l = (desc, estadoItem, extra = {}) => ({ desc, marca: 'X', cant: 1, estadoItem, precio: 10, fob: 10, ...extra });
const s = (id, estado, productos, extra = {}) => ({
  id, correlativo: `RFQ-${id}`, cliente: 'Bombas del Sur', estado, vendedorNombre: 'Ana', vendedorId: 'u1', vendedorEmail: 'ana@hermaco.net', tipo: 'RFQ',
  fechaS: dia(1), fechaCreacion: dia(1), modalidad: 'Aéreo', productos, ...extra
});
const DATOS = [
  s('1', 'Pedido', [l('bomba', 'Pedido'), l('tubo', 'Pedido')]),
  s('2', 'Venta Perdida', [l('codo', 'Venta Perdida')]),
  s('3', 'Anulado', [l('valvula', 'Anulado')])
];
// Lo que daba el código anterior con DATOS (pedidos ÷ cotizadas por solicitud y solicitudes con venta perdida ÷ solicitudes), medido contra él
const ANTERIOR = { conversion: '100.0', incidencia: '33.3' };

const mm = (matches) => { window.matchMedia = () => ({ matches, addEventListener() {}, removeEventListener() {} }); };
const matchMediaOriginal = window.matchMedia;
const esperar = (ms = 80) => new Promise((r) => setTimeout(r, ms));
const guardar = (clave, valor) => sessionStorage.setItem(clave, JSON.stringify(valor));
const montar = (Vista, solicitudes) => {
  window.innerWidth = 1280;
  mm(false);
  return render(<MemoryRouter><Vista role="comprador" solicitudes={solicitudes} ordenesCompra={[]} /></MemoryRouter>);
};
const tarjeta = (etiqueta) => [...document.querySelectorAll('span')].find((x) => x.textContent.trim() === etiqueta && x.className.includes('uppercase'))?.closest('div.rounded-xl');
const valor = (etiqueta) => tarjeta(etiqueta).querySelector('span.font-mono.text-xl').textContent;
const unidadDe = (etiqueta) => tarjeta(etiqueta).querySelector('span.font-mono.text-xl').nextElementSibling?.textContent ?? null;
const detalle = (etiqueta) => tarjeta(etiqueta).querySelector('p.truncate');
const verIncidencia = async () => { fireEvent.click(screen.getByRole('button', { name: 'Ventas perdidas' })); await esperar(); };

beforeEach(() => {
  sessionStorage.clear();
  globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
});
afterEach(() => { cleanup(); reiniciarCapasParaPruebas(); reiniciarPopoverUnico(); reiniciarObservadorVisible(); sessionStorage.clear(); window.matchMedia = matchMediaOriginal; });

describe('Dashboard de Análisis: Conversión a pedido por ítems', () => {
  it('2 ganados, 1 venta perdida y 1 anulado dan 50 % (2 de 4 ítems cerrados), no el valor anterior ni 66,7 %', async () => {
    montar(Dashboard, DATOS);
    await esperar();
    expect(valor('Conversión a pedido')).toBe('50.0');
    expect(unidadDe('Conversión a pedido')).toBe('%');
    expect(valor('Conversión a pedido')).not.toBe(ANTERIOR.conversion);
    expect(valor('Conversión a pedido')).not.toBe('66.7');
    expect(detalle('Conversión a pedido').textContent).toBe('2 de 4 ítems cerrados');
  });

  it('el title dice la fórmula por ítems y el nombre del KPI no cambia', async () => {
    montar(Dashboard, DATOS);
    await esperar();
    const titulo = detalle('Conversión a pedido').getAttribute('title');
    expect(titulo).toContain('Conversión 50 %: 2 ítems ganados de 4 cerrados');
    expect(titulo).toContain('Ítems ganados ÷ ítems cerrados');
    expect(titulo).not.toMatch(/RFQ|Total Cotizadas|solicitudes cotizadas/);
    expect(tarjeta('Conversión a pedido')).toBeTruthy();
  });

  it('los ítems abiertos no cuentan y van en el title ("N ítems abiertos no cuentan"), no en el subtexto', async () => {
    montar(Dashboard, [...DATOS, s('4', 'Cotizado', [l('bomba', 'Cotizado'), l('tubo', 'Pendiente', { fob: 0, precio: 0 })])]);
    await esperar();
    expect(valor('Conversión a pedido')).toBe('50.0');
    expect(detalle('Conversión a pedido').textContent).toBe('2 de 4 ítems cerrados');
    expect(detalle('Conversión a pedido').getAttribute('title')).toContain('2 ítems abiertos no cuentan');
  });

  it('sin ítems cerrados muestra "—" (sin %), no "0%" ni "null", y su title lo explica', async () => {
    montar(Dashboard, [s('1', 'Cotizado', [l('bomba', 'Cotizado')]), s('2', 'Pendiente', [l('tubo', 'Pendiente', { fob: 0, precio: 0 })])]);
    await esperar();
    expect(valor('Conversión a pedido')).toBe('—');
    expect(unidadDe('Conversión a pedido')).toBeNull();
    expect(detalle('Conversión a pedido').textContent).toBe('0 de 0 ítems cerrados');
    expect(detalle('Conversión a pedido').getAttribute('title')).toContain('Sin ítems cerrados: no hay conversión');
    expect(document.body.textContent).not.toMatch(/null|NaN/);
  });

  it('sin solicitudes tampoco hay conversión: "—"', async () => {
    montar(Dashboard, []);
    await esperar();
    expect(valor('Conversión a pedido')).toBe('—');
  });

  it('un pedido aprobado sin notificar (PED-0020) no cuenta como ganado: con otra solicitud de 1 ganado y 1 venta perdida da 50 %, no 33 %', async () => {
    montar(Dashboard, [{ ...PED_0020, fechaS: dia(1), fechaCreacion: dia(1) }, s('1', 'Pedido Parcial', [l('bomba', 'Pedido'), l('tubo', 'Venta Perdida')])]);
    await esperar();
    expect(valor('Conversión a pedido')).toBe('50.0');
    expect(detalle('Conversión a pedido').textContent).toBe('1 de 2 ítems cerrados');
    expect(detalle('Conversión a pedido').getAttribute('title')).toContain('2 ítems abiertos no cuentan');
  });

  it('un pedido aprobado sin notificar solo no da conversión', async () => {
    montar(Dashboard, [{ ...PED_0020, fechaS: dia(1), fechaCreacion: dia(1) }]);
    await esperar();
    expect(valor('Conversión a pedido')).toBe('—');
  });

  it('con el filtro de vendedor del dashboard la conversión cuenta solo ese vendedor (3 de 7, no 4 de 8)', async () => {
    guardar('analisis_vendedor_filter', 'Ana');
    const bombas = [
      s('1', 'Pedido', [l('bomba', 'Pedido', { cant: 5 }), l('tubo', 'Pedido', { cant: 3 })]),
      s('2', 'Venta Perdida', [l('codo', 'Venta Perdida')]),
      s('3', 'Denegado', [l('codo', 'Cancelado')]),
      s('4', 'Anulado', [l('valvula', 'Anulado')]),
      s('5', 'Cotizado', [l('bomba', 'Cotizado')]),
      s('7', 'Pedido Parcial', [l('bomba', 'Pedido', { cant: 2 }), l('tubo', 'Venta Perdida')])
    ];
    montar(Dashboard, [...bombas, s('9', 'Pedido', [l('bomba', 'Pedido', { cant: 9 })], { vendedorNombre: 'Luis Pérez', vendedorId: 'u2' })]);
    await esperar();
    expect(detalle('Conversión a pedido').textContent).toBe('3 de 7 ítems cerrados');
  });

  it('la cifra del KPI es la del Directorio de Clientes con los mismos datos (un solo cliente: 3 de 7, 42,9 %)', async () => {
    const bombas = [
      s('1', 'Pedido', [l('bomba', 'Pedido', { cant: 5 }), l('tubo', 'Pedido', { cant: 3 })]),
      s('2', 'Venta Perdida', [l('codo', 'Venta Perdida')]),
      s('3', 'Denegado', [l('codo', 'Cancelado')]),
      s('4', 'Anulado', [l('valvula', 'Anulado')]),
      s('5', 'Cotizado', [l('bomba', 'Cotizado')]),
      s('7', 'Pedido Parcial', [l('bomba', 'Pedido', { cant: 2 }), l('tubo', 'Venta Perdida')]),
      s('8', 'Pedido', [l('bomba', 'Cotizado', { cant: 4 })])
    ];
    montar(Dashboard, bombas);
    await esperar();
    const kpi = valor('Conversión a pedido');
    expect(kpi).toBe('42.9');
    expect(detalle('Conversión a pedido').getAttribute('title')).toContain('Conversión 42,9 %: 3 ítems ganados de 7 cerrados');
    cleanup();
    montar(DirectorioClientes, bombas);
    await esperar();
    const fila = [...document.querySelectorAll('table tbody tr')].find((tr) => tr.textContent.includes('Bombas del Sur'));
    expect([...fila.querySelectorAll('[title]')].find((e) => e.getAttribute('title').startsWith('Conversión '))
      .getAttribute('title')).toContain('Conversión 42,9 %: 3 ítems ganados de 7 cerrados');
  });
});

describe('Dashboard de Análisis: Incidencia comercial por ítems', () => {
  it('1 venta perdida entre 4 ítems cerrados da 25 % (no el valor anterior), y dice "1 de 4 ítems cerrados"', async () => {
    montar(Dashboard, DATOS);
    await esperar();
    await verIncidencia();
    expect(valor('Incidencia comercial')).toBe('25.0');
    expect(unidadDe('Incidencia comercial')).toBe('%');
    expect(valor('Incidencia comercial')).not.toBe(ANTERIOR.incidencia);
    expect(detalle('Incidencia comercial').textContent).toBe('1 de 4 ítems cerrados');
  });

  it('el title dice que es ventas perdidas ÷ ítems cerrados, con los ítems abiertos', async () => {
    montar(Dashboard, [...DATOS, s('4', 'Cotizado', [l('bomba', 'Cotizado')])]);
    await esperar();
    await verIncidencia();
    const titulo = detalle('Incidencia comercial').getAttribute('title');
    expect(titulo).toContain('Incidencia comercial 25 %: 1 ítem en venta perdida de 4 cerrados');
    expect(titulo).toContain('Ítems en venta perdida ÷ ítems cerrados');
    expect(titulo).toContain('1 ítem abierto no cuenta');
    expect(titulo).not.toMatch(/sobre solicitudes del período/);
  });

  it('la incidencia no cambia cuando llegan solicitudes pendientes o cotizadas nuevas (el denominador son solo los ítems cerrados)', async () => {
    const nuevas = Array.from({ length: 10 }, (_, i) => s(`n${i}`, 'Pendiente', [l('bomba', 'Pendiente', { fob: 0, precio: 0 })]));
    montar(Dashboard, [...DATOS, ...nuevas]);
    await esperar();
    await verIncidencia();
    expect(valor('Incidencia comercial')).toBe('25.0');
    expect(detalle('Incidencia comercial').textContent).toBe('1 de 4 ítems cerrados');
  });

  it('los rechazos y las anulaciones cuentan en el denominador pero no en el numerador', async () => {
    montar(Dashboard, [
      s('1', 'Venta Perdida', [l('a', 'Venta Perdida')]),
      s('2', 'Denegado', [l('b', 'Cancelado'), l('c', 'Cancelado')]),
      s('3', 'Anulado', [l('d', 'Anulado'), l('e', 'Anulado')])
    ]);
    await esperar();
    await verIncidencia();
    expect(valor('Incidencia comercial')).toBe('20.0');
    expect(detalle('Incidencia comercial').textContent).toBe('1 de 5 ítems cerrados');
  });
});
