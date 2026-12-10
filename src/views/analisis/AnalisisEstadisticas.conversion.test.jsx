// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../firebase', () => ({ auth: { currentUser: { uid: 'u1', email: 'yo@hermaco.net' } }, db: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), updateDoc: vi.fn(), collection: vi.fn(), query: vi.fn(), where: vi.fn(), onSnapshot: vi.fn(() => () => {}) }));
vi.mock('../../utils/exportarExcel', () => ({ exportarMovimientosExcel: vi.fn(), exportarTodosLosMovimientosExcel: vi.fn(), extraerTodosLosMovimientos: vi.fn(() => []) }));

import { AnalisisEstadisticas as Dashboard } from './AnalisisEstadisticas';
import { DetalleClientesAnalisis as DirectorioClientes } from './DetalleClientesAnalisis';
import { DetalleVendedoresAnalisis as DirectorioVendedores } from './DetalleVendedoresAnalisis';
import { reiniciarCapasParaPruebas } from '../../components/filtros/capasAtras';
import { reiniciarPopoverUnico } from '../../utils/popoverUnico';
import { reiniciarObservadorVisible } from '../../utils/observadorVisible';
import { PED_0020 } from '../../utils/casosMetricas.fixtures';

/**
 * Tabla "Vendedores" y lista "Top Clientes" del dashboard de Análisis (F8d, commit 5): la conversión sale de la misma fuente que los Directorios
 * (`resumirEntidades`), así que con los mismos filtros las cifras coinciden; el vendedor se agrupa por nombre normalizado y el cliente en blanco es
 * "Consumidor Final". Datos: "Bombas del Sur" y el vendedor "Ana" de la prueba del Directorio (3 ítems ganados de 7 cerrados, 43 %).
 */
const dia = (n) => new Date(Date.now() - n * 86400000);
const l = (desc, estadoItem, extra = {}) => ({ desc, marca: 'X', cant: 1, estadoItem, precio: 10, fob: 10, ...extra });
const s = (id, estado, productos, extra = {}) => ({
  id, correlativo: `RFQ-${id}`, cliente: 'Bombas del Sur', estado, vendedorNombre: 'Ana', vendedorId: 'u1', vendedorEmail: 'ana@hermaco.net', tipo: 'RFQ',
  fechaS: dia(1), fechaCreacion: dia(1), modalidad: 'Aéreo', productos, ...extra
});
const BOMBAS = [
  s('1', 'Pedido', [l('bomba', 'Pedido', { cant: 5 }), l('tubo', 'Pedido', { cant: 3 })]),
  s('2', 'Venta Perdida', [l('codo', 'Venta Perdida')]),
  s('3', 'Denegado', [l('codo', 'Cancelado')]),
  s('4', 'Anulado', [l('valvula', 'Anulado')]),
  s('5', 'Cotizado', [l('bomba', 'Cotizado')]),
  s('6', 'Pendiente', [l('tubo', 'Pendiente', { fob: 0, precio: 0 })]),
  s('7', 'Pedido Parcial', [l('bomba', 'Pedido', { cant: 2 }), l('tubo', 'Venta Perdida')]),
  s('8', 'Pedido', [l('bomba', 'Cotizado', { cant: 4 })])
];
const OTROS = [
  s('9', 'Pedido', [l('bomba', 'Pedido')], { cliente: 'Otro Cliente', vendedorNombre: 'Luis Pérez', vendedorId: 'u2', vendedorEmail: 'luis@hermaco.net' }),
  s('10', 'Venta Perdida', [l('bomba', 'Venta Perdida')], { cliente: 'Otro Cliente', vendedorNombre: 'Luis Pérez', vendedorId: 'u2', vendedorEmail: 'luis@hermaco.net' }),
  { ...PED_0020, vendedorNombre: 'Sara', fechaS: dia(1), fechaCreacion: dia(1) } // cliente "Cliente C", un pedido aprobado sin notificar: sin ítems cerrados
];
const TODAS = [...BOMBAS, ...OTROS];

const mm = (matches) => { window.matchMedia = () => ({ matches, addEventListener() {}, removeEventListener() {} }); };
const matchMediaOriginal = window.matchMedia;
const esperar = (ms = 80) => new Promise((r) => setTimeout(r, ms));
const guardar = (clave, valor) => sessionStorage.setItem(clave, JSON.stringify(valor));
const montar = (Vista, solicitudes, { movil = false } = {}) => {
  window.innerWidth = movil ? 400 : 1280;
  mm(movil);
  return render(<MemoryRouter><Vista role="comprador" solicitudes={solicitudes} ordenesCompra={[]} /></MemoryRouter>);
};
const tarjeta = (titulo) => [...document.querySelectorAll('h2')].find((h) => h.textContent.trim() === titulo)?.closest('.surface');
const esConversion = (e) => /^(Conversión |Sin ítems cerrados)/.test(e.getAttribute('title') || '');
const filasTopClientes = () => [...tarjeta('Top Clientes').querySelectorAll('div[class*="space-y-2.5"] > div, div.divide-y > div')];
const filaTop = (nombre) => filasTopClientes().find((f) => f.textContent.includes(nombre));
const tituloDe = (fila) => [...fila.querySelectorAll('[title]')].find(esConversion).getAttribute('title');
const tablaVendedores = () => [...document.querySelectorAll('table')].find((t) => t.querySelector('thead th')?.textContent.trim() === 'Vendedor');
const filasVendedores = () => [...tablaVendedores().querySelectorAll('tbody tr')];
const nombreFila = (tr) => tr.querySelector('td span.truncate').textContent.trim();
const filaVend = (nombre) => filasVendedores().find((tr) => nombreFila(tr) === nombre);
const filasDirectorio = () => [...document.querySelectorAll('table tbody tr')];
const tituloDirectorio = (nombre) => {
  const fila = filasDirectorio().find((tr) => (tr.querySelector(`button[title^="Ver historial de ${nombre}"]`) || tr.querySelector(`div[title^="Ver historial de ${nombre}"]`)));
  return [...fila.querySelectorAll('[title]')].find(esConversion).getAttribute('title');
};

beforeEach(() => {
  sessionStorage.clear();
  globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
});
afterEach(() => { cleanup(); reiniciarCapasParaPruebas(); reiniciarPopoverUnico(); reiniciarObservadorVisible(); sessionStorage.clear(); window.matchMedia = matchMediaOriginal; });

describe('Dashboard de Análisis: Top Clientes y tabla Vendedores contra los Directorios', () => {
  it('Top Clientes: "Bombas del Sur" muestra 43 % conv con el mismo title que el Directorio de Clientes', async () => {
    montar(Dashboard, TODAS);
    await esperar();
    const fila = filaTop('Bombas del Sur');
    const etiqueta = [...fila.querySelectorAll('[title]')].find(esConversion);
    expect(etiqueta.textContent.replace(/\s+/g, ' ').trim()).toBe('43% conv');
    expect(etiqueta.className).toContain('neutral');
    const titulo = etiqueta.getAttribute('title');
    expect(titulo).toBe('Conversión 42,9 %: 3 ítems ganados de 7 cerrados (1 solicitud ganada + 1 parcial). 3 ítems abiertos no cuentan');
    cleanup();
    montar(DirectorioClientes, TODAS);
    await esperar();
    expect(tituloDirectorio('Bombas del Sur')).toBe(titulo);
  });

  it('Top Clientes: un cliente sin ítems cerrados (pedido aprobado sin notificar) muestra "— conv" en tono suave', async () => {
    montar(Dashboard, TODAS);
    await esperar();
    const etiqueta = [...filaTop('Cliente C').querySelectorAll('[title]')].find(esConversion);
    expect(etiqueta.textContent.replace(/\s+/g, ' ').trim()).toBe('— conv');
    expect(etiqueta.className).toContain('suave');
  });

  it('tabla Vendedores: "Efectividad" pasa a "Conversión" y la de Ana es la del Directorio de Vendedores (43 %)', async () => {
    montar(Dashboard, TODAS);
    await esperar();
    const th = [...tablaVendedores().querySelectorAll('thead th')].map((x) => x.textContent.trim());
    expect(th).toEqual(['Vendedor', 'Total Solicitudes', 'Cotizadas', 'Pedidos', 'Conversión']);
    expect(screen.queryAllByText('Efectividad')).toHaveLength(0);
    expect([...tablaVendedores().querySelectorAll('thead th')].find((x) => x.textContent.trim() === 'Conversión').getAttribute('title')).toContain('Ítems ganados ÷ ítems cerrados');
    const celdas = [...filaVend('Ana').querySelectorAll('td')];
    expect(celdas[1].textContent).toBe('8');
    const etiqueta = celdas[4].querySelector('[title]');
    expect(etiqueta.textContent).toBe('43%');
    expect(etiqueta.className).toContain('neutral');
    const titulo = etiqueta.getAttribute('title');
    cleanup();
    montar(DirectorioVendedores, TODAS);
    await esperar();
    expect(tituloDirectorio('Ana')).toBe(titulo);
  });

  it('tabla Vendedores: Sara no tiene ítems cerrados y muestra "—" en tono suave; Luis, 1 ganado de 2 cerrados, 50 %', async () => {
    montar(Dashboard, TODAS);
    await esperar();
    const sara = filaVend('Sara').querySelectorAll('td')[4].querySelector('[title]');
    expect(sara.textContent).toBe('—');
    expect(sara.className).toContain('suave');
    expect(filaVend('Luis Pérez').querySelectorAll('td')[4].textContent).toBe('50%');
  });

  it('con el filtro de cliente del dashboard, la tabla y el Directorio de Vendedores siguen coincidiendo', async () => {
    guardar('analisis_cliente_search', 'bombas');
    montar(Dashboard, TODAS);
    await esperar();
    expect(filasVendedores().map(nombreFila)).toEqual(['Ana']);
    const titulo = filaVend('Ana').querySelectorAll('td')[4].querySelector('[title]').getAttribute('title');
    cleanup();
    montar(DirectorioVendedores, TODAS);
    await esperar();
    expect(tituloDirectorio('Ana')).toBe(titulo);
  });

  it('móvil: la lista Top Clientes y "Rendimiento por Vendedor" muestran la misma conversión que escritorio y los Directorios', async () => {
    montar(Dashboard, TODAS, { movil: true });
    await esperar();
    const top = filaTop('Bombas del Sur');
    const etiqueta = [...top.querySelectorAll('[title]')].find(esConversion);
    expect(etiqueta.textContent).toBe('43%');
    expect(etiqueta.getAttribute('title')).toBe('Conversión 42,9 %: 3 ítems ganados de 7 cerrados (1 solicitud ganada + 1 parcial). 3 ítems abiertos no cuentan');
    const vend = [...tarjeta('Rendimiento por Vendedor').querySelectorAll('div.divide-y > div')].find((f) => f.textContent.includes('Ana'));
    expect([...vend.querySelectorAll('[title]')].find(esConversion).textContent).toBe('43%');
  });
});

describe('Dashboard de Análisis: entidades cuyas solicitudes no traen ítems', () => {
  it('un cliente y un vendedor sin ítems siguen en las listas, con la conversión "—" (no 0 %)', async () => {
    montar(Dashboard, [s('1', 'Pendiente', [], { cliente: 'Sin Ítems', vendedorNombre: 'Sin Ítems V' }), ...BOMBAS]);
    await esperar();
    expect([...filaTop('Sin Ítems').querySelectorAll('[title]')].find(esConversion).textContent.replace(/\s+/g, ' ').trim()).toBe('— conv');
    expect(filaVend('Sin Ítems V').querySelectorAll('td')[4].textContent).toBe('—');
  });
});

describe('Dashboard de Análisis: la conversión respeta los filtros del dashboard', () => {
  it('con el filtro de vendedor, la conversión de Top Clientes cuenta solo las solicitudes de ese vendedor (3 de 7, no 4 de 8)', async () => {
    guardar('analisis_vendedor_filter', 'Ana');
    montar(Dashboard, [...BOMBAS, s('x', 'Pedido', [l('bomba', 'Pedido', { cant: 9 })], { vendedorNombre: 'Luis Pérez', vendedorId: 'u2' })]);
    await esperar();
    expect(tituloDe(filaTop('Bombas del Sur'))).toContain('3 ítems ganados de 7 cerrados');
  });

  it('con el filtro de cliente, la conversión de la tabla cuenta solo las solicitudes de ese cliente (3 de 7, no 3 de 8)', async () => {
    guardar('analisis_cliente_search', 'bombas');
    montar(Dashboard, [...BOMBAS, s('y', 'Venta Perdida', [l('z', 'Venta Perdida')], { cliente: 'Otro Cliente' })]);
    await esperar();
    expect(filaVend('Ana').querySelectorAll('td')[4].querySelector('[title]').getAttribute('title')).toContain('3 ítems ganados de 7 cerrados');
  });
});

describe('Dashboard de Análisis: agrupación', () => {
  it('con varias formas del mismo nombre, la fila de la tabla y la de Top Clientes muestran la más larga, sin importar el orden', async () => {
    const vend = (a, b) => [s('1', 'Cotizado', [l('a', 'Cotizado')], { vendedorNombre: a }), s('2', 'Cotizado', [l('b', 'Cotizado')], { vendedorNombre: b })];
    const cli = (a, b) => [s('1', 'Cotizado', [l('a', 'Cotizado')], { cliente: a }), s('2', 'Cotizado', [l('b', 'Cotizado')], { cliente: b })];
    for (const [a, b] of [['Ana Martínez', 'Ana Martínez.'], ['Ana Martínez.', 'Ana Martínez']]) {
      montar(Dashboard, vend(a, b));
      await esperar();
      expect(filasVendedores().map(nombreFila)).toEqual(['Ana Martínez.']);
      cleanup();
    }
    for (const [a, b] of [['Ferretería Éxito', 'Ferretería Éxito.'], ['Ferretería Éxito.', 'Ferretería Éxito']]) {
      montar(Dashboard, cli(a, b));
      await esperar();
      expect(filasTopClientes()).toHaveLength(1);
      expect(filasTopClientes()[0].textContent).toContain('Ferretería Éxito.');
      cleanup();
    }
  });

  it('las variantes de un vendedor ("Ana Martínez" y "ana martinez") son una sola fila de la tabla, como en el Directorio', async () => {
    const dos = [
      s('1', 'Pedido', [l('a', 'Pedido')], { vendedorNombre: 'Ana Martínez' }),
      s('2', 'Venta Perdida', [l('b', 'Venta Perdida')], { vendedorNombre: 'ana martinez' }),
      s('3', 'Cotizado', [l('c', 'Cotizado')], { vendedorNombre: 'Luis' })
    ];
    montar(Dashboard, dos);
    await esperar();
    expect(filasVendedores()).toHaveLength(2);
    const ana = filaVend('Ana Martínez');
    expect(ana.querySelectorAll('td')[1].textContent).toBe('2');
    expect(ana.querySelectorAll('td')[4].textContent).toBe('50%');
  });

  it('las variantes de un cliente son una sola fila de Top Clientes y un cliente en blanco es "Consumidor Final" (antes "Desconocido")', async () => {
    const x = (id, cliente) => { const sol = s(id, 'Cotizado', [l('a', 'Cotizado')]); if (cliente === undefined) delete sol.cliente; else sol.cliente = cliente; return sol; };
    montar(Dashboard, [x('1', 'Ferretería Éxito'), x('2', ' FERRETERIA EXITO '), x('3', undefined), x('4', '   ')]);
    await esperar();
    const nombres = filasTopClientes().map((f) => f.textContent);
    expect(nombres).toHaveLength(2);
    expect(nombres.some((t) => t.includes('Consumidor Final'))).toBe(true);
    expect(nombres.some((t) => t.includes('Desconocido'))).toBe(false);
  });
});
