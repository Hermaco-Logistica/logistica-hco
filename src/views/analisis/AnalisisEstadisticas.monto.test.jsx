// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../firebase', () => ({ auth: { currentUser: { uid: 'u1', email: 'yo@hermaco.net' } }, db: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), updateDoc: vi.fn(), collection: vi.fn(), query: vi.fn(), where: vi.fn(), onSnapshot: vi.fn(() => () => {}) }));
vi.mock('../../utils/exportarExcel', () => ({ exportarMovimientosExcel: vi.fn(), exportarTodosLosMovimientosExcel: vi.fn(), extraerTodosLosMovimientos: vi.fn(() => []) }));

import { AnalisisEstadisticas as Dashboard } from './AnalisisEstadisticas';
import { DetalleVendedoresAnalisis as DirectorioVendedores } from './DetalleVendedoresAnalisis';
import { reiniciarCapasParaPruebas } from '../../components/filtros/capasAtras';
import { reiniciarPopoverUnico } from '../../utils/popoverUnico';
import { reiniciarObservadorVisible } from '../../utils/observadorVisible';

/**
 * "{monto} en pedidos" de la tarjeta "Volumen cotizado" del dashboard (F8d, commit 8): suma solo los ítems cuyo estado final es Ganado (pedido confirmado),
 * la misma regla del "Monto en Pedidos" de los Directorios. Un ítem de venta perdida dentro de un Pedido guardado no suma (antes sí, porque todo ítem de una
 * solicitud "Pedido" que no fuera Cotizado ni Pendiente contaba como pedido) y un pedido aprobado sin notificar tampoco, hasta que se genera el pedido.
 * La fórmula de precio no cambia (precioUnitario, precio, subtotal ÷ cantidad, fob).
 */
const dia = (n) => new Date(Date.now() - n * 86400000);
const l = (desc, estadoItem, extra = {}) => ({ desc, marca: 'X', cant: 1, estadoItem, precio: 10, fob: 10, ...extra });
const s = (id, estado, productos, extra = {}) => ({
  id, correlativo: `RFQ-${id}`, cliente: 'Bombas del Sur', estado, vendedorNombre: 'Ana', vendedorId: 'u1', vendedorEmail: 'ana@hermaco.net', tipo: 'RFQ',
  fechaS: dia(1), fechaCreacion: dia(1), modalidad: 'Aéreo', productos, ...extra
});
const NEGOCIACION = { turno: 'compras', resultado: 'pendiente' };
// Lo que sumaba el código anterior en las dos pruebas marcadas con ANTERIOR, medido contra él (solo contaba estadoItem "Pedido" o "Comprado", o todo ítem de una
// solicitud cuyo estado derivado fuera "Pedido" que no fuera Cotizado ni Pendiente: no veía el "Pedido Parcial" de un ítem y sí sumaba el pedido sin notificar).
const ANTERIOR = { pedidoSinNotificar: '$30.00', itemPedidoParcial: '$0.00' };

const mm = (matches) => { window.matchMedia = () => ({ matches, addEventListener() {}, removeEventListener() {} }); };
const matchMediaOriginal = window.matchMedia;
const esperar = (ms = 80) => new Promise((r) => setTimeout(r, ms));
const guardar = (clave, valor) => sessionStorage.setItem(clave, JSON.stringify(valor));
const montar = (Vista, solicitudes, { movil = false } = {}) => {
  window.innerWidth = movil ? 400 : 1280;
  mm(movil);
  return render(<MemoryRouter><Vista role="comprador" solicitudes={solicitudes} ordenesCompra={[]} /></MemoryRouter>);
};
const tarjetaVolumen = () => [...document.querySelectorAll('span')].find((x) => x.textContent.trim() === 'Volumen cotizado' && x.className.includes('uppercase')).closest('div.rounded-xl');
const enPedidos = () => tarjetaVolumen().querySelector('p.truncate').textContent.replace(' en pedidos', '');
const cotizado = () => tarjetaVolumen().querySelector('span.font-mono.text-xl').textContent;
const filaDirectorio = () => document.querySelector('table tbody tr');
const celdaDirectorio = (nombre) => {
  const ths = [...document.querySelectorAll('thead th')].map((t) => t.textContent.trim());
  return filaDirectorio().querySelectorAll('td')[ths.indexOf(nombre)].textContent.trim();
};

beforeEach(() => {
  sessionStorage.clear();
  globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
});
afterEach(() => { cleanup(); reiniciarCapasParaPruebas(); reiniciarPopoverUnico(); reiniciarObservadorVisible(); sessionStorage.clear(); window.matchMedia = matchMediaOriginal; });

describe('Dashboard de Análisis: "en pedidos" suma solo ítems Ganado', () => {
  it('un ítem ganado suma su monto (3 unidades a $10 = $30)', async () => {
    montar(Dashboard, [s('1', 'Pedido', [l('bomba', 'Pedido', { cant: 3 })])]);
    await esperar();
    expect(enPedidos()).toBe('$30.00');
    expect(cotizado()).toBe('$30.00');
  });

  it('un pedido aprobado sin notificar no suma, aunque la solicitud esté en Pedido y el ítem tenga precio', async () => {
    montar(Dashboard, [s('1', 'Pedido', [l('bomba', 'Pedido', { cant: 3, negociacion: NEGOCIACION })])]);
    await esperar();
    expect(enPedidos()).toBe('$0.00');
    expect(enPedidos()).not.toBe(ANTERIOR.pedidoSinNotificar);
    expect(cotizado()).toBe('$30.00'); // sigue dentro del volumen cotizado
  });

  it('el mismo ítem con el pedido generado sí suma', async () => {
    montar(Dashboard, [s('1', 'Pedido', [l('bomba', 'Pedido', { cant: 3, negociacion: NEGOCIACION, pedidoGenerado: true })])]);
    await esperar();
    expect(enPedidos()).toBe('$30.00');
  });

  it('un ítem de venta perdida dentro de un Pedido guardado no suma', async () => {
    montar(Dashboard, [s('1', 'Pedido', [l('bomba', 'Pedido'), l('tubo', 'Venta Perdida', { cant: 2 })])]);
    await esperar();
    expect(enPedidos()).toBe('$10.00');
    expect(cotizado()).toBe('$30.00');
  });

  it('un ítem sin estadoItem y con motivo de venta perdida dentro de un Pedido guardado no suma', async () => {
    montar(Dashboard, [s('1', 'Pedido', [l('bomba', 'Pedido'), l('tubo', undefined, { cant: 2, motivoVentaPerdida: { nombre: 'Precio' } })])]);
    await esperar();
    expect(enPedidos()).toBe('$10.00');
  });

  it('un ítem con estadoItem "Pedido Parcial" cuenta como ganado (el código anterior no lo veía)', async () => {
    montar(Dashboard, [s('1', 'Pedido Parcial', [l('bomba', 'Pedido Parcial', { cant: 2 })])]);
    await esperar();
    expect(enPedidos()).toBe('$20.00');
    expect(enPedidos()).not.toBe(ANTERIOR.itemPedidoParcial);
  });

  it('un ítem rechazado o cancelado dentro de un Pedido tampoco suma', async () => {
    montar(Dashboard, [s('1', 'Pedido', [l('bomba', 'Pedido'), l('codo', 'Cancelado', { cant: 4 })])]);
    await esperar();
    expect(enPedidos()).toBe('$10.00');
  });

  it('un ítem Cotizado dentro de una solicitud Pedido no suma', async () => {
    montar(Dashboard, [s('1', 'Pedido', [l('bomba', 'Pedido'), l('tubo', 'Cotizado', { cant: 5 })])]);
    await esperar();
    expect(enPedidos()).toBe('$10.00');
  });

  it('un ítem con precio cero no suma nada y no rompe el total', async () => {
    montar(Dashboard, [s('1', 'Pedido', [l('bomba', 'Pedido', { precio: 0, fob: 0 }), l('tubo', 'Pedido', { cant: 2 })])]);
    await esperar();
    expect(enPedidos()).toBe('$20.00');
  });

  it('móvil: la misma tarjeta dice lo mismo', async () => {
    montar(Dashboard, [s('1', 'Pedido', [l('bomba', 'Pedido'), l('tubo', 'Venta Perdida', { cant: 2 })])], { movil: true });
    await esperar();
    expect(enPedidos()).toBe('$10.00');
  });
});

describe('Dashboard de Análisis: el monto en pedidos iguala al del Directorio de Vendedores con la misma fórmula de precio', () => {
  const DATOS = [
    s('1', 'Pedido', [l('bomba', 'Pedido', { cant: 5 }), l('tubo', 'Pedido', { cant: 3 })]),
    s('2', 'Venta Perdida', [l('codo', 'Venta Perdida')]),
    s('3', 'Pedido', [l('valvula', 'Pedido'), l('codo', 'Venta Perdida', { cant: 2 })]),
    s('4', 'Pedido', [l('bomba', 'Pedido', { cant: 3, negociacion: NEGOCIACION })]),
    s('5', 'Pedido Parcial', [l('bomba', 'Pedido', { cant: 2 }), l('tubo', 'Cotizado', { cant: 9 })]),
    s('6', 'Pedido', [l('sin-precio-unitario', 'Pedido', { cant: 4, precio: 0, fob: 0, subtotal: 80 })])
  ];

  it('con los mismos datos suman lo mismo (80 + 10 + 20 de los ítems ganados y 80 del subtotal: $190)', async () => {
    montar(Dashboard, DATOS);
    await esperar();
    const dashboard = enPedidos();
    const dashboardCotizado = cotizado();
    cleanup();
    montar(DirectorioVendedores, DATOS);
    await esperar();
    expect(dashboard).toBe('$190.00');
    expect(celdaDirectorio('Monto en Pedidos')).toBe(dashboard);
    expect(celdaDirectorio('Monto Cotizado')).toBe(dashboardCotizado);
  });

  it('con el filtro de vendedor del dashboard siguen coincidiendo', async () => {
    guardar('analisis_vendedor_filter', 'Ana');
    const datos = [...DATOS, s('9', 'Pedido', [l('bomba', 'Pedido', { cant: 50 })], { vendedorNombre: 'Luis Pérez', vendedorId: 'u2' })];
    montar(Dashboard, datos);
    await esperar();
    const dashboard = enPedidos();
    cleanup();
    montar(DirectorioVendedores, datos.filter((x) => x.vendedorNombre === 'Ana'));
    await esperar();
    expect(dashboard).toBe('$190.00');
    expect(celdaDirectorio('Monto en Pedidos')).toBe(dashboard);
  });

  it('la fórmula de precio no cambió: el subtotal ÷ cantidad sigue valiendo cuando no hay precio ni fob', async () => {
    montar(Dashboard, [s('1', 'Pedido', [l('x', 'Pedido', { cant: 5, precio: 0, fob: 0, subtotal: 500 })])]);
    await esperar();
    expect(enPedidos()).toBe('$500.00');
  });
});
