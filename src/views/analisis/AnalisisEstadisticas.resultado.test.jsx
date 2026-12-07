// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../firebase', () => ({ auth: { currentUser: { uid: 'u1', email: 'yo@hermaco.net' } }, db: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), updateDoc: vi.fn(), collection: vi.fn(), query: vi.fn(), where: vi.fn(), onSnapshot: vi.fn(() => () => {}) }));
vi.mock('../../utils/exportarExcel', () => ({ exportarTodosLosMovimientosExcel: vi.fn(), exportarMovimientosExcel: vi.fn(), extraerTodosLosMovimientos: vi.fn(() => []) }));

import { AnalisisEstadisticas as Dashboard } from './AnalisisEstadisticas';
import { exportarTodosLosMovimientosExcel } from '../../utils/exportarExcel';
import { DetalleProductosAnalisis as Directorio } from './DetalleProductosAnalisis';
import { CLAVE_FILTRO_RESULTADO, OPCIONES_RESULTADO, useFiltroResultado, RESULTADOS_FILTRO, coincideResultado, esResultadoValido } from './utils/filtroResultado';
import { reiniciarCapasParaPruebas } from '../../components/filtros/capasAtras';
import { reiniciarPopoverUnico } from '../../utils/popoverUnico';
import { reiniciarObservadorVisible } from '../../utils/observadorVisible';

/**
 * Filtro "Resultado" unificado del dashboard y del Directorio de productos (F8d, commit 10): siete opciones (Ganada, Ganada parcial, En curso, Venta perdida,
 * Rechazada, Anulada y Sin ítems) calculadas por ítems con `resultadoSolicitud`, sin leer el `resultado` guardado en la solicitud. Un valor viejo en sesión
 * ("completo", "parcial"...) se descarta: se ve y se aplica como "Todos", no cuenta como filtro y se limpia de la sesión.
 * Una solicitud sintética por resultado (producto propio para que el Directorio las distinga); las demás cubren período, vendedor y cliente.
 */
const dia = (n) => new Date(Date.now() - n * 86400000);
const l = (desc, estadoItem, extra = {}) => ({ desc, marca: 'X', cant: 1, estadoItem, precio: 10, fob: 10, ...extra });
const s = (id, estado, productos, extra = {}) => ({
  id, correlativo: `RFQ-${id}`, cliente: 'Bombas del Sur', estado, vendedorNombre: 'Ana', vendedorId: 'u1', vendedorEmail: 'ana@hermaco.net', tipo: 'RFQ',
  fechaS: dia(1), fechaCreacion: dia(1), modalidad: 'Aéreo', productos, ...extra
});
const POR_RESULTADO = {
  Ganada: s('GAN', 'Pedido', [l('p-ganada', 'Pedido')]),
  'Ganada parcial': s('PAR', 'Pedido Parcial', [l('p-parcial', 'Pedido'), l('p-parcial-perdido', 'Venta Perdida')]),
  'En curso': s('CUR', 'Cotizado', [l('p-curso', 'Cotizado')]),
  'Venta perdida': s('VPE', 'Venta Perdida', [l('p-perdida', 'Venta Perdida')]),
  Rechazada: s('REC', 'Denegado', [l('p-rechazada', 'Cancelado')]),
  Anulada: s('ANU', 'Anulado', [l('p-anulada', 'Anulado')]),
  'Sin ítems': s('SIN', 'Pendiente', [])
};
const SIETE = Object.values(POR_RESULTADO);

const mm = (matches) => { window.matchMedia = () => ({ matches, addEventListener() {}, removeEventListener() {} }); };
const matchMediaOriginal = window.matchMedia;
const esperar = (ms = 80) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const guardar = (clave, valor) => sessionStorage.setItem(clave, JSON.stringify(valor));
const guardado = (clave) => JSON.parse(sessionStorage.getItem(clave));
const dashboard = (solicitudes) => { window.innerWidth = 1280; mm(false); return render(<MemoryRouter><Dashboard role="gerente" solicitudes={solicitudes} ordenesCompra={[]} /></MemoryRouter>); };
const directorio = (solicitudes) => { window.innerWidth = 1280; mm(false); return render(<MemoryRouter><Directorio role="comprador" solicitudes={solicitudes} ordenesCompra={[]} /></MemoryRouter>); };
const contador = () => Number(document.querySelector('span[aria-live]').textContent.match(/\d+/)[0]);
const selector = () => screen.getByRole('combobox', { name: 'Filtrar por resultado' });
const limpiar = () => screen.queryByRole('button', { name: /^Limpiar filtros/ });
const productosDirectorio = () => [...document.querySelectorAll('table tbody tr')].map((tr) => tr.textContent).filter((x) => /p-[a-z]/i.test(x));
const hayProducto = (nombre) => productosDirectorio().some((x) => x.toLowerCase().includes(nombre));

beforeEach(() => {
  sessionStorage.clear();
  globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
});
afterEach(async () => { cleanup(); await new Promise((r) => setTimeout(r, 40)); reiniciarCapasParaPruebas(); reiniciarPopoverUnico(); reiniciarObservadorVisible(); sessionStorage.clear(); window.matchMedia = matchMediaOriginal; });

describe('vocabulario del filtro', () => {
  it('son siete resultados y las etiquetas del selector salen del catálogo de la columna "Resultado"', () => {
    expect(RESULTADOS_FILTRO).toEqual(['Ganada', 'Ganada parcial', 'Venta perdida', 'Rechazada', 'Anulada', 'En curso', 'Sin ítems']);
    expect(OPCIONES_RESULTADO.map((o) => o.label).sort()).toEqual([...RESULTADOS_FILTRO].sort());
    RESULTADOS_FILTRO.forEach((r) => expect(esResultadoValido(r)).toBe(true));
    ['completo', 'parcial', 'denegado', 'en_proceso', '', null, undefined].forEach((v) => expect(esResultadoValido(v)).toBe(false));
  });

  it('el selector del dashboard ofrece "Todos" y las siete opciones, sin nombres viejos', async () => {
    dashboard(SIETE);
    await esperar();
    fireEvent.click(selector());
    await esperar();
    const nombres = screen.getAllByRole('option').map((o) => o.textContent.trim());
    expect(nombres).toEqual(['Todos', ...OPCIONES_RESULTADO.map((o) => o.label)]);
    ['Completo', 'Parcial', 'Denegado', 'En proceso', 'Cerrado con anulaciones', 'Totalmente anulado'].forEach((viejo) => expect(nombres).not.toContain(viejo));
  });

  it('coincideResultado: sin filtro pasa todo y con filtro compara el resultado por ítems', () => {
    expect(coincideResultado(POR_RESULTADO.Ganada, '')).toBe(true);
    expect(coincideResultado(POR_RESULTADO.Ganada, 'Ganada')).toBe(true);
    expect(coincideResultado(POR_RESULTADO.Ganada, 'En curso')).toBe(false);
    expect(coincideResultado(null, 'Sin ítems')).toBe(true);
  });
});

describe('dashboard: las siete opciones filtran bien', () => {
  it.each(RESULTADOS_FILTRO)('con "%s" en sesión solo queda la solicitud de ese resultado', async (resultado) => {
    guardar(CLAVE_FILTRO_RESULTADO, resultado);
    dashboard(SIETE);
    await esperar();
    expect(contador()).toBe(1);
    expect(selector().textContent).toContain(resultado);
  });

  it('elegirla en el selector filtra y guarda el valor nuevo en la clave de sesión; "Todos" vuelve a las siete', async () => {
    dashboard(SIETE);
    await esperar();
    expect(contador()).toBe(7);
    fireEvent.click(selector());
    await esperar();
    fireEvent.click(screen.getByRole('option', { name: 'Ganada parcial' }));
    await esperar();
    expect(contador()).toBe(1);
    expect(guardado(CLAVE_FILTRO_RESULTADO)).toBe('Ganada parcial');
    fireEvent.click(selector());
    await esperar();
    fireEvent.click(screen.getByRole('option', { name: 'Todos' }));
    await esperar();
    expect(contador()).toBe(7);
  });
});

describe('valor guardado en sesión', () => {
  it.each(['completo', 'parcial', 'denegado', 'cualquier cosa'])('el valor viejo "%s" se ve como "Todos", no cuenta como filtro y se limpia de la sesión', async (viejo) => {
    guardar(CLAVE_FILTRO_RESULTADO, viejo);
    dashboard(SIETE);
    await esperar();
    expect(contador()).toBe(7);
    expect(limpiar()).toBeNull();
    expect(screen.queryByRole('button', { name: /^Filtros \(/ })).toBeNull();
    expect(selector().textContent).not.toContain(viejo);
    expect(guardado(CLAVE_FILTRO_RESULTADO)).toBe('');
  });

  it('un valor válido se conserva en la sesión y cuenta como filtro activo, también con la vista sin datos', async () => {
    guardar(CLAVE_FILTRO_RESULTADO, 'En curso');
    dashboard([]);
    await esperar();
    expect(guardado(CLAVE_FILTRO_RESULTADO)).toBe('En curso');
    expect(limpiar().getAttribute('aria-label')).toBe('Limpiar filtros (1 activo)');
    cleanup();
    dashboard(SIETE);
    await esperar();
    expect(guardado(CLAVE_FILTRO_RESULTADO)).toBe('En curso');
    expect(contador()).toBe(1);
  });
});

describe('Excel de movimientos del dashboard', () => {
  it('la etiqueta del período nombra el filtro con el texto nuevo ("Resultado: Ganada parcial")', async () => {
    exportarTodosLosMovimientosExcel.mockClear();
    guardar(CLAVE_FILTRO_RESULTADO, 'Ganada parcial');
    dashboard(SIETE);
    await esperar();
    fireEvent.click(screen.getByRole('button', { name: /Exportar Excel/ }));
    expect(exportarTodosLosMovimientosExcel).toHaveBeenCalledTimes(1);
    expect(exportarTodosLosMovimientosExcel.mock.calls[0][3].periodoLabel).toMatch(/Resultado: Ganada parcial(?:$| \|)/);
  });
});

describe('useFiltroResultado', () => {
  it('con un valor viejo guardado, ningún render intermedio lo devuelve: siempre "" (no hay un instante con el filtro viejo aplicado)', () => {
    guardar(CLAVE_FILTRO_RESULTADO, 'completo');
    const vistos = [];
    const { rerender } = renderHook(() => { const r = useFiltroResultado(); vistos.push(r[0]); return r; });
    rerender();
    expect(vistos.length).toBeGreaterThan(0);
    expect(vistos.every((v) => v === '')).toBe(true);
    expect(guardado(CLAVE_FILTRO_RESULTADO)).toBe('');
  });

  it('con un valor válido guardado lo devuelve desde el primer render', () => {
    guardar(CLAVE_FILTRO_RESULTADO, 'Anulada');
    const vistos = [];
    renderHook(() => { const r = useFiltroResultado(); vistos.push(r[0]); return r; });
    expect(vistos.every((v) => v === 'Anulada')).toBe(true);
  });
});

describe('no lee el resultado guardado en la solicitud', () => {
  const GUARDADO_DESFASADO = s('DES', 'Cotizado', [l('p-desfasada', 'Cotizado')], { resultado: 'completo' });

  it('una solicitud con resultado guardado "completo" que por ítems es "En curso" aparece con "En curso" y no con "Ganada"', async () => {
    guardar(CLAVE_FILTRO_RESULTADO, 'En curso');
    dashboard([GUARDADO_DESFASADO]);
    await esperar();
    expect(contador()).toBe(1);
    cleanup();
    guardar(CLAVE_FILTRO_RESULTADO, 'Ganada');
    dashboard([GUARDADO_DESFASADO]);
    await esperar();
    expect(contador()).toBe(0);
  });

  it('una solicitud con resultado guardado "denegado" que por ítems es "Ganada" aparece con "Ganada"', async () => {
    guardar(CLAVE_FILTRO_RESULTADO, 'Ganada');
    dashboard([s('DEN', 'Pedido', [l('p-ganada2', 'Pedido')], { resultado: 'denegado' })]);
    await esperar();
    expect(contador()).toBe(1);
  });
});

describe('combinado con período, vendedor y cliente', () => {
  const EXTRA = [
    s('G2', 'Pedido', [l('p-ganada', 'Pedido')], { vendedorNombre: 'Luis', vendedorId: 'u2' }), // otro vendedor
    s('G3', 'Pedido', [l('p-ganada', 'Pedido')], { cliente: 'Otro Cliente' }), // otro cliente
    s('G4', 'Pedido', [l('p-ganada', 'Pedido')], { fechaS: dia(200), fechaCreacion: dia(200) }) // fuera del período de 30 días
  ];

  it('con "Ganada", vendedor Ana, cliente "bombas" y 30 días solo queda la solicitud GAN', async () => {
    guardar(CLAVE_FILTRO_RESULTADO, 'Ganada');
    guardar('analisis_vendedor_filter', 'Ana');
    guardar('analisis_cliente_search', 'bombas');
    dashboard([...SIETE, ...EXTRA]);
    await esperar();
    expect(contador()).toBe(1);
  });

  it('con solo "Ganada" y el período por defecto quedan GAN, G2 y G3 (G4 queda fuera por fecha)', async () => {
    guardar(CLAVE_FILTRO_RESULTADO, 'Ganada');
    dashboard([...SIETE, ...EXTRA]);
    await esperar();
    expect(contador()).toBe(3);
  });
});

describe('Directorio de productos: filtra igual que el dashboard', () => {
  it.each(RESULTADOS_FILTRO)('con "%s" en sesión, los productos son los de las solicitudes de ese resultado', async (resultado) => {
    guardar(CLAVE_FILTRO_RESULTADO, resultado);
    directorio(SIETE);
    await esperar();
    const esperados = POR_RESULTADO[resultado].productos.map((p) => p.desc);
    esperados.forEach((nombre) => expect(hayProducto(nombre), nombre).toBe(true));
    expect(productosDirectorio()).toHaveLength(esperados.length);
  });

  it('un valor viejo en sesión se descarta también aquí: se ven todos los productos y la clave se limpia', async () => {
    guardar(CLAVE_FILTRO_RESULTADO, 'completo');
    directorio(SIETE);
    await esperar();
    expect(productosDirectorio().length).toBeGreaterThanOrEqual(7);
    expect(guardado(CLAVE_FILTRO_RESULTADO)).toBe('');
  });

  it('con los mismos datos y la misma clave, el Directorio y el dashboard dejan las mismas solicitudes', async () => {
    guardar(CLAVE_FILTRO_RESULTADO, 'En curso');
    dashboard(SIETE);
    await esperar();
    expect(contador()).toBe(1);
    cleanup();
    directorio(SIETE);
    await esperar();
    expect(hayProducto('p-curso')).toBe(true);
    expect(productosDirectorio()).toHaveLength(1);
  });

  it('no lee el resultado guardado: la solicitud con resultado "completo" que es "En curso" sale con "En curso"', async () => {
    guardar(CLAVE_FILTRO_RESULTADO, 'En curso');
    directorio([s('DES', 'Cotizado', [l('p-desfasada', 'Cotizado')], { resultado: 'completo' })]);
    await esperar();
    expect(hayProducto('p-desfasada')).toBe(true);
  });
});
