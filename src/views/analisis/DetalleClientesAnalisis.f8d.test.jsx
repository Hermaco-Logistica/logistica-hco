// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../../firebase', () => ({ auth: { currentUser: { uid: 'u1', email: 'yo@hermaco.net' } }, db: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), updateDoc: vi.fn(), collection: vi.fn(), query: vi.fn(), where: vi.fn(), onSnapshot: vi.fn(() => () => {}) }));
vi.mock('../../utils/exportarExcel', () => ({ exportarMovimientosExcel: vi.fn(), exportarTodosLosMovimientosExcel: vi.fn(), extraerTodosLosMovimientos: vi.fn(() => []) }));

import { DetalleClientesAnalisis as Directorio } from './DetalleClientesAnalisis';
import { DetalleClienteHistorial } from './DetalleClienteHistorial';
import { reiniciarCapasParaPruebas } from '../../components/filtros/capasAtras';
import { reiniciarPopoverUnico } from '../../utils/popoverUnico';
import { CLIENTE_K, PED_0020 } from '../../utils/casosMetricas.fixtures';

/**
 * Directorio de Clientes (F8d, commit 3): conversión por ítems (ganados ÷ cerrados), "Ganadas" con las solicitudes ganadas y parciales, anulaciones,
 * ventas perdidas y rechazos con la regla única (`estadoFinalItem`) y la misma cifra que el Historial de Cliente con los mismos filtros.
 *
 * Datos del cliente "Bombas del Sur" (los de la prueba de conversión de los Historiales, precio 10 por unidad):
 *  RFQ-1 Pedido: BOMBA 5 u. y TUBO 3 u. ganados · RFQ-2 venta perdida · RFQ-3 rechazo (Cancelado) · RFQ-4 anulado · RFQ-5 cotizado
 *  RFQ-6 pendiente · RFQ-7 Pedido Parcial: BOMBA 2 u. ganado y TUBO venta perdida · RFQ-8 Pedido con un BOMBA Cotizado (no cuenta como ganado)
 * Ganados 3, cerrados 7 (3 ganados, 2 ventas perdidas, 1 rechazo y 1 anulado), abiertos 3: 42,9 %; 1 solicitud ganada y 1 parcial.
 */
const dia = (n) => new Date(Date.now() - n * 86400000);
const l = (desc, estadoItem, extra = {}) => ({ desc, marca: 'X', cant: 1, estadoItem, precio: 10, fob: 10, ...extra });
const s = (id, estado, productos, extra = {}) => ({
  id, correlativo: `RFQ-${id}`, cliente: 'Bombas del Sur', estado, vendedorNombre: 'Ana', vendedorId: 'u1', tipo: 'RFQ', fechaS: dia(1), fechaCreacion: dia(1), modalidad: 'Aéreo', productos, ...extra
});
const DATOS = [
  s('1', 'Pedido', [l('bomba', 'Pedido', { cant: 5 }), l('tubo', 'Pedido', { cant: 3 })]),
  s('2', 'Venta Perdida', [l('codo', 'Venta Perdida')]),
  s('3', 'Denegado', [l('codo', 'Cancelado')]),
  s('4', 'Anulado', [l('valvula', 'Anulado')]),
  s('5', 'Cotizado', [l('bomba', 'Cotizado')]),
  s('6', 'Pendiente', [l('tubo', 'Pendiente', { fob: 0, precio: 0 })]),
  s('7', 'Pedido Parcial', [l('bomba', 'Pedido', { cant: 2 }), l('tubo', 'Venta Perdida')]),
  s('8', 'Pedido', [l('bomba', 'Cotizado', { cant: 4 })])
];
const OTRO_VENDEDOR = [s('9', 'Pedido', [l('bomba', 'Pedido', { cant: 6 })], { vendedorNombre: 'Luis', vendedorId: 'u2' })];

const mm = (matches) => { window.matchMedia = () => ({ matches, addEventListener() {}, removeEventListener() {} }); };
const matchMediaOriginal = window.matchMedia;
const esperar = (ms = 80) => new Promise((r) => setTimeout(r, ms));
const guardar = (clave, valor) => sessionStorage.setItem(clave, JSON.stringify(valor));
const montarDirectorio = (solicitudes) => {
  mm(false);
  return render(<MemoryRouter><Directorio role="comprador" solicitudes={solicitudes} ordenesCompra={[]} /></MemoryRouter>);
};
const montarHistorial = (solicitudes) => {
  mm(false);
  return render(
    <MemoryRouter initialEntries={['/analisis/cliente/Bombas%20del%20Sur']}>
      <Routes><Route path="/analisis/cliente/:clienteId" element={<DetalleClienteHistorial role="comprador" solicitudes={solicitudes} ordenesCompra={[]} />} /></Routes>
    </MemoryRouter>
  );
};
const columna = (nombre) => [...document.querySelectorAll('thead th')].findIndex((th) => th.textContent.trim() === nombre);
const filas = () => [...document.querySelectorAll('table tbody tr')];
const celda = (fila, nombre) => fila.querySelectorAll('td')[columna(nombre)];
const texto = (td) => td.textContent.replace(/\s+/g, ' ').trim();
const filaDe = (cliente) => filas().find((tr) => texto(tr.querySelectorAll('td')[1]) === cliente);
const tituloConversionHistorial = () => screen.getByText('Conversión').closest('.surface').querySelector('[title]').getAttribute('title');
const tarjetasMoviles = () => [...document.querySelector('div.md\\:hidden.space-y-3').children];

beforeEach(() => {
  sessionStorage.clear();
  globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
});
afterEach(() => { cleanup(); reiniciarCapasParaPruebas(); reiniciarPopoverUnico(); sessionStorage.clear(); window.matchMedia = matchMediaOriginal; });

describe('Directorio de Clientes: cifras por ítem y paridad con el Historial de Cliente', () => {
  it('Bombas del Sur: conversión 43 % (3 de 7 ítems cerrados), 1 ganada + 1 parcial, y la regla única de ventas perdidas, rechazos y anulaciones', async () => {
    montarDirectorio(DATOS);
    await esperar();
    const fila = filaDe('Bombas del Sur');
    expect(texto(celda(fila, 'Total Solicitudes'))).toBe('8');
    expect(texto(celda(fila, 'Ganadas'))).toBe('1+1 parc.');
    expect(texto(celda(fila, 'Conversión'))).toBe('43%');
    expect(texto(celda(fila, 'Anulaciones'))).toBe('1');
    expect(texto(celda(fila, 'Ventas perdidas'))).toBe('2');
    expect(texto(celda(fila, 'Rechazos'))).toBe('1');
  });

  it('el title de la conversión es el mismo texto del Historial de Cliente (con los ítems abiertos) y no hay texto visible nuevo', async () => {
    montarDirectorio(DATOS);
    await esperar();
    const etiqueta = celda(filaDe('Bombas del Sur'), 'Conversión').querySelector('[title]');
    const titulo = etiqueta.getAttribute('title');
    expect(titulo).toBe('Conversión 42,9 %: 3 ítems ganados de 7 cerrados (1 solicitud ganada + 1 parcial). 3 ítems abiertos no cuentan');
    expect(etiqueta.textContent).toBe('43%');
    cleanup();
    montarHistorial(DATOS);
    await esperar();
    expect(tituloConversionHistorial()).toBe(titulo);
  });

  it('con el filtro de vendedor del dashboard, el Directorio y el Historial dan las mismas cifras de conversión, ganados y cerrados', async () => {
    guardar('analisis_vendedor_filter', 'Ana');
    montarDirectorio([...DATOS, ...OTRO_VENDEDOR]);
    await esperar();
    const fila = filaDe('Bombas del Sur');
    expect(texto(celda(fila, 'Total Solicitudes'))).toBe('8');
    const titulo = celda(fila, 'Conversión').querySelector('[title]').getAttribute('title');
    expect(titulo).toContain('3 ítems ganados de 7 cerrados (1 solicitud ganada + 1 parcial)');
    cleanup();
    montarHistorial([...DATOS, ...OTRO_VENDEDOR]);
    await esperar();
    expect(tituloConversionHistorial()).toBe(titulo);
  });

  it('sin el filtro, la solicitud de otro vendedor suma en la misma fila (2 ganadas y 1 parcial) y el Historial coincide', async () => {
    montarDirectorio([...DATOS, ...OTRO_VENDEDOR]);
    await esperar();
    const fila = filaDe('Bombas del Sur');
    expect(texto(celda(fila, 'Ganadas'))).toBe('2+1 parc.');
    const titulo = celda(fila, 'Conversión').querySelector('[title]').getAttribute('title');
    expect(titulo).toContain('4 ítems ganados de 8 cerrados (2 solicitudes ganadas + 1 parcial)');
    cleanup();
    montarHistorial([...DATOS, ...OTRO_VENDEDOR]);
    await esperar();
    expect(tituloConversionHistorial()).toBe(titulo);
  });

  it('la tarjeta móvil dice lo mismo que la fila: Ganadas "1+1 parc." y conversión 43 % con el mismo title', async () => {
    montarDirectorio(DATOS);
    await esperar();
    const tarjeta = tarjetasMoviles().find((t) => t.textContent.includes('Bombas del Sur'));
    expect(tarjeta.textContent).toContain('Ganadas');
    expect(tarjeta.textContent.replace(/\s+/g, ' ')).toContain('1+1 parc.');
    const valor = [...tarjeta.querySelectorAll('[title]')].find((e) => e.getAttribute('title').startsWith('Conversión '));
    expect(valor.textContent).toBe('43%');
    expect(valor.getAttribute('title')).toBe('Conversión 42,9 %: 3 ítems ganados de 7 cerrados (1 solicitud ganada + 1 parcial). 3 ítems abiertos no cuentan');
  });

  it('el Cliente K sintético: 29 de 66 ítems cerrados (44 %, 43,9 %), 16 solicitudes ganadas y 2 parciales, 20 anulaciones, 15 ventas perdidas y 2 rechazos', async () => {
    montarDirectorio(CLIENTE_K.map((x) => ({ ...x, vendedorNombre: 'Ana', fechaS: dia(1), fechaCreacion: dia(1) })));
    await esperar();
    const fila = filaDe('Cliente K');
    expect(texto(celda(fila, 'Total Solicitudes'))).toBe('39');
    expect(texto(celda(fila, 'Ganadas'))).toBe('16+2 parc.');
    expect(texto(celda(fila, 'Conversión'))).toBe('44%');
    expect(celda(fila, 'Conversión').querySelector('[title]').getAttribute('title')).toBe(
      'Conversión 43,9 %: 29 ítems ganados de 66 cerrados (16 solicitudes ganadas + 2 parciales). 3 ítems abiertos no cuentan'
    );
    expect(texto(celda(fila, 'Anulaciones'))).toBe('20');
    expect(texto(celda(fila, 'Ventas perdidas'))).toBe('15');
    expect(texto(celda(fila, 'Rechazos'))).toBe('2');
  });
});

describe('Directorio de Clientes: sin ítems cerrados, pedido sin confirmar y Consumidor Final', () => {
  it('un cliente con solo ítems abiertos muestra "—" (en tono suave), no "0%" ni "null%", y su title lo explica', async () => {
    montarDirectorio([s('1', 'Cotizado', [l('bomba', 'Cotizado')], { cliente: 'Solo Abiertos' })]);
    await esperar();
    const etiqueta = celda(filaDe('Solo Abiertos'), 'Conversión').querySelector('[title]');
    expect(etiqueta.textContent).toBe('—');
    expect(etiqueta.className).toContain('suave');
    expect(etiqueta.getAttribute('title')).toBe('Sin ítems cerrados: no hay conversión (0 solicitudes ganadas + 0 parciales). 1 ítem abierto no cuenta');
    expect(document.body.textContent).not.toMatch(/null%|NaN/);
  });

  it('la etiqueta de la conversión es neutra (sin semáforo): 100 %, 43 % y 5 % usan el mismo tono', async () => {
    const dato = (cliente, ganados, perdidos) => s(cliente, 'Pedido Parcial', [
      ...Array.from({ length: ganados }, (_, i) => l(`g${i}`, 'Pedido')),
      ...Array.from({ length: perdidos }, (_, i) => l(`v${i}`, 'Venta Perdida'))
    ], { cliente });
    montarDirectorio([dato('Todo', 1, 0), dato('Medio', 3, 4), dato('Poco', 1, 19)]);
    await esperar();
    const clases = ['Todo', 'Medio', 'Poco'].map((c) => celda(filaDe(c), 'Conversión').querySelector('[title]').className);
    expect(new Set(clases).size).toBe(1);
    expect(clases[0]).toContain('neutral');
    expect(clases[0]).not.toMatch(/exito|azul|suave/);
  });

  it('un pedido aprobado sin notificar (PED-0020) no es ganado: 0 ganadas, conversión "—" y 2 ítems abiertos', async () => {
    montarDirectorio([{ ...PED_0020, vendedorNombre: 'Ana', fechaS: dia(1), fechaCreacion: dia(1) }]);
    await esperar();
    const fila = filaDe('Cliente C');
    expect(texto(celda(fila, 'Ganadas'))).toBe('0');
    expect(texto(celda(fila, 'Conversión'))).toBe('—');
    expect(celda(fila, 'Conversión').querySelector('[title]').getAttribute('title')).toContain('2 ítems abiertos no cuentan');
  });

  it('un Pedido guardado con un ítem de venta perdida cuenta ese ítem como venta perdida, no como ganado', async () => {
    montarDirectorio([s('1', 'Pedido', [l('a', 'Pedido'), l('b', 'Venta Perdida')], { cliente: 'Mixto' })]);
    await esperar();
    const fila = filaDe('Mixto');
    expect(texto(celda(fila, 'Ventas perdidas'))).toBe('1');
    expect(texto(celda(fila, 'Conversión'))).toBe('50%');
    expect(texto(celda(fila, 'Ganadas'))).toBe('0+1 parc.');
  });

  it('"Consumidor Final" sale en una sola fila aunque falte el cliente, esté en blanco o venga en minúsculas', async () => {
    const sinNombre = (id, cliente) => { const x = s(id, 'Cotizado', [l('bomba', 'Cotizado')]); if (cliente === undefined) delete x.cliente; else x.cliente = cliente; return x; };
    montarDirectorio([sinNombre('1', undefined), sinNombre('2', ''), sinNombre('3', '   '), sinNombre('4', 'consumidor final'), sinNombre('5', 'Consumidor Final')]);
    await esperar();
    expect(filas()).toHaveLength(1);
    expect(texto(filas()[0].querySelectorAll('td')[1])).toBe('Consumidor Final');
    expect(texto(celda(filas()[0], 'Total Solicitudes'))).toBe('5');
  });

  it('un cliente cuyas solicitudes no traen ítems sigue en la lista, con sus solicitudes y la conversión "—"', async () => {
    montarDirectorio([s('1', 'Pendiente', [], { cliente: 'Sin Ítems' }), s('2', 'Cotizado', [l('bomba', 'Cotizado')], { cliente: 'Con Ítems' })]);
    await esperar();
    expect(filas().map((tr) => texto(tr.querySelectorAll('td')[1])).sort()).toEqual(['Con Ítems', 'Sin Ítems']);
    expect(texto(celda(filaDe('Sin Ítems'), 'Total Solicitudes'))).toBe('1');
    expect(texto(celda(filaDe('Sin Ítems'), 'Conversión'))).toBe('—');
  });
});

describe('Directorio de Clientes: encabezados y orden', () => {
  it('los encabezados nuevos son "Ganadas" y "Conversión" con su title, y ya no hay "Ganadas (Pedidos)"', async () => {
    montarDirectorio(DATOS);
    await esperar();
    const th = (nombre) => [...document.querySelectorAll('thead th')].find((x) => x.textContent.trim() === nombre);
    expect(screen.queryByText('Ganadas (Pedidos)')).toBeNull();
    expect(th('Ganadas').getAttribute('title')).toContain('todos sus ítems ganados');
    expect(th('Conversión').getAttribute('title')).toContain('Ítems ganados ÷ ítems cerrados');
  });

  it('el orden "Más ganadas" usa las solicitudes ganadas de la columna Ganadas y desempata por el total de solicitudes', async () => {
    const solo = (cliente, ganadas, otras) => [
      ...Array.from({ length: ganadas }, (_, i) => s(`${cliente}-g${i}`, 'Pedido', [l('a', 'Pedido')], { cliente })),
      ...Array.from({ length: otras }, (_, i) => s(`${cliente}-o${i}`, 'Cotizado', [l('a', 'Cotizado')], { cliente }))
    ];
    guardar('analisis_clientes_dir_orden', 'pedidos');
    montarDirectorio([...solo('Pocas', 1, 0), ...solo('Muchas', 3, 0), ...solo('Empate Grande', 1, 5), ...solo('Ninguna', 0, 9)]);
    await esperar();
    expect(filas().map((tr) => texto(tr.querySelectorAll('td')[1]))).toEqual(['Muchas', 'Empate Grande', 'Pocas', 'Ninguna']);
    expect(screen.getAllByText('Más ganadas').length).toBeGreaterThan(0);
    expect(screen.queryByText('Más Pedidos')).toBeNull();
  });

  it('el Volumen Estimado suma todos los ítems con precio (fórmula de siempre) y el orden "Mayor Monto" lo usa', async () => {
    guardar('analisis_clientes_dir_orden', 'monto');
    montarDirectorio([...DATOS, s('x', 'Cotizado', [l('a', 'Cotizado', { cant: 100 })], { cliente: 'Grande' }), s('y', 'Cotizado', [l('a', 'Cotizado')], { cliente: 'Chico' })]);
    await esperar();
    expect(texto(celda(filaDe('Bombas del Sur'), 'Volumen Estimado'))).toBe('$190.00');
    expect(filas().map((tr) => texto(tr.querySelectorAll('td')[1]))).toEqual(['Grande', 'Bombas del Sur', 'Chico']);
  });

  it('el orden "Más anulaciones" cuenta ítems anulados por estado final, aunque la solicitud siga como Pedido', async () => {
    const x = (cliente, anulados) => s(cliente, 'Pedido', [l('a', 'Pedido'), ...Array.from({ length: anulados }, (_, i) => l(`n${i}`, 'Anulado'))], { cliente });
    guardar('analisis_clientes_dir_orden', 'anulaciones');
    montarDirectorio([x('Una', 1), x('Tres', 3), x('Dos', 2)]);
    await esperar();
    expect(filas().map((tr) => texto(tr.querySelectorAll('td')[1]))).toEqual(['Tres', 'Dos', 'Una']);
  });
});
