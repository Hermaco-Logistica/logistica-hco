import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

/**
 * Seguimiento de Pedidos (DashboardPedidos): filtro "Filtrar por Vendedor".
 * Firebase mockeado: onSnapshot entrega de inmediato las solicitudes y las órdenes de compra de prueba (datos sintéticos).
 */
const mocks = vi.hoisted(() => ({ solicitudes: [], ordenes: [] }));

vi.mock('../../src/firebase', () => ({ auth: { currentUser: { uid: 'u1', email: 'x@hermaco.net' } }, db: {} }));
vi.mock('firebase/firestore', () => {
  const snap = (rows) => ({ docs: rows.map((d) => ({ id: d.id, data: () => d })) });
  return {
    collection: (_db, name) => ({ __name: name }),
    doc: () => ({}),
    query: (ref) => ref,
    where: () => ({}),
    onSnapshot: (ref, cb) => { cb(snap(ref.__name === 'solicitudes' ? mocks.solicitudes : mocks.ordenes)); return () => {}; },
    updateDoc: vi.fn(), serverTimestamp: vi.fn(), getDoc: vi.fn(async () => ({ exists: () => false })), getDocFromServer: vi.fn(async () => ({ exists: () => false })),
    runTransaction: vi.fn()
  };
});
vi.mock('../../src/emails', () => ({ enviarEvento: vi.fn() }));
vi.mock('../../src/services/trackingStatusService', () => ({ consultarTrackingStatus: vi.fn(), trackingStatusEnabled: false }));
vi.mock('../../src/services/proveedoresService', () => ({
  buscarProveedoresGuardados: vi.fn(async () => []), guardarProveedorSiNoExiste: vi.fn(), normalizarNombreProveedor: (x) => String(x || '').trim()
}));

import { DashboardPedidos } from '../../src/views/pedidos/DashboardPedidos';

// 12 ítems de Ana, 3 de Luis, 1 con espacios alrededor del nombre (Carlos) y 1 sin nombre. 17 ítems en total: dos páginas.
const NOMBRES = [...Array(12).fill('Ana Martínez'), ...Array(3).fill('Luis Pérez'), '  Carlos Mejía  ', ''];
const solicitud = (nombre, i) => ({
  id: `s${i}`, correlativo: `RFQ-${i}`, cliente: `Cliente ${i}`, estado: 'Pedido', vendedorNombre: nombre, vendedorEmail: 'v@hermaco.net',
  productos: [{ desc: `ITEM-${(nombre || 'SIN').trim().split(' ')[0]}-${i}`, marca: 'X', cantidad: 1, precio: 10, fobReal: 5, estadoItem: 'Pedido', fechaCompromiso: '15/12/2026' }]
});
const filas = () => within(document.querySelector('table tbody')).queryAllByText(/^ITEM-/).map((e) => e.textContent);
const selectVendedor = (indice = 0) => screen.queryAllByText('Filtrar por Vendedor')[indice]?.parentElement.querySelector('select');
const pie = () => screen.getByText(/^Página \d+ de \d+ \(\d+ ítems\)$/).textContent;
const montar = (role) => render(<DashboardPedidos role={role} />);

beforeEach(() => { localStorage.clear(); mocks.solicitudes = NOMBRES.map(solicitud); mocks.ordenes = []; });
afterEach(cleanup);

describe('Filtrar por Vendedor: quién lo ve', () => {
  it.each(['comprador', 'administrador', 'gerente'])('%s ve el filtro en el panel de escritorio y en el acordeón móvil', (role) => {
    montar(role);
    expect(screen.getAllByText('Filtrar por Vendedor')).toHaveLength(1);
    fireEvent.click(screen.getByText(/^Filtros/));
    expect(screen.getAllByText('Filtrar por Vendedor')).toHaveLength(2);
    expect(selectVendedor(1)).toBeTruthy();
  });

  it('el vendedor no lo ve, ni en escritorio ni en el acordeón móvil', () => {
    montar('vendedor');
    fireEvent.click(screen.getByText(/^Filtros/));
    expect(screen.queryByText('Filtrar por Vendedor')).toBeNull();
    expect(screen.queryByText('TODOS LOS VENDEDORES')).toBeNull();
  });
});

describe('Filtrar por Vendedor: opciones y filtrado', () => {
  it('las opciones salen de los ítems: sin duplicados, con trim, orden alfabético y "Sin asignar" al final', () => {
    montar('comprador');
    expect([...selectVendedor().options].map((o) => o.textContent)).toEqual(['TODOS LOS VENDEDORES', 'ANA MARTÍNEZ', 'CARLOS MEJÍA', 'LUIS PÉREZ', 'SIN ASIGNAR']);
  });

  it('"Sin asignar" no aparece si todos los ítems tienen vendedor', () => {
    mocks.solicitudes = NOMBRES.filter(Boolean).map(solicitud);
    montar('comprador');
    expect([...selectVendedor().options].map((o) => o.textContent)).not.toContain('SIN ASIGNAR');
  });

  it('elegir un vendedor deja solo sus filas; "Todos" las restaura', () => {
    montar('comprador');
    expect(filas()).toHaveLength(10);
    fireEvent.change(selectVendedor(), { target: { value: 'Luis Pérez' } });
    expect(filas().sort()).toEqual(['ITEM-Luis-12', 'ITEM-Luis-13', 'ITEM-Luis-14']);
    fireEvent.change(selectVendedor(), { target: { value: '' } });
    expect(filas()).toHaveLength(10);
    expect(pie()).toBe('Página 1 de 2 (17 ítems)');
  });

  it('el nombre con espacios alrededor coincide con su opción (trim)', () => {
    montar('comprador');
    fireEvent.change(selectVendedor(), { target: { value: 'Carlos Mejía' } });
    expect(filas()).toEqual(['ITEM-Carlos-15']);
  });

  it('"Sin asignar" muestra solo los ítems sin nombre', () => {
    montar('comprador');
    const sinAsignar = [...selectVendedor().options].find((o) => o.textContent === 'SIN ASIGNAR');
    fireEvent.change(selectVendedor(), { target: { value: sinAsignar.value } });
    expect(filas()).toEqual(['ITEM-SIN-16']);
  });

  it('el gerente también filtra', () => {
    montar('gerente');
    fireEvent.change(selectVendedor(), { target: { value: 'Luis Pérez' } });
    expect(filas()).toHaveLength(3);
  });

  it('cambiar de vendedor vuelve a la página 1', () => {
    montar('comprador');
    fireEvent.click(screen.getAllByRole('button').find((b) => b.textContent.trim() === 'Siguiente' || b.querySelector('svg.lucide-chevron-right') !== null && b.textContent.trim() === ''));
    expect(pie()).toBe('Página 2 de 2 (17 ítems)');
    fireEvent.change(selectVendedor(), { target: { value: 'Ana Martínez' } });
    expect(pie()).toBe('Página 1 de 2 (12 ítems)');
  });
});

describe('Filtrar por Vendedor: contador, papelera y valores guardados', () => {
  it('suma el vendedor al contador de filtros activos del acordeón', () => {
    montar('comprador');
    expect(screen.getByText(/^Filtros/).textContent).toBe('Filtros');
    fireEvent.change(selectVendedor(), { target: { value: 'Luis Pérez' } });
    expect(screen.getByText(/^Filtros/).textContent).toBe('Filtros (1)');
  });

  it('la papelera de escritorio limpia el vendedor', () => {
    montar('comprador');
    fireEvent.change(selectVendedor(), { target: { value: 'Luis Pérez' } });
    expect(filas()).toHaveLength(3);
    fireEvent.click(screen.getAllByTitle('Limpiar filtros').at(-1));
    expect(selectVendedor().value).toBe('');
    expect(filas()).toHaveLength(10);
  });

  it('la papelera móvil limpia el vendedor', () => {
    montar('comprador');
    fireEvent.change(selectVendedor(), { target: { value: 'Luis Pérez' } });
    fireEvent.click(screen.getAllByTitle('Limpiar filtros')[0]);
    expect(selectVendedor().value).toBe('');
    expect(filas()).toHaveLength(10);
  });

  it('un vendedor guardado en localStorage con rol vendedor se ignora', () => {
    localStorage.setItem('dp_filterVendedor', JSON.stringify('Luis Pérez'));
    montar('vendedor');
    expect(filas()).toHaveLength(10);
    expect(pie()).toBe('Página 1 de 2 (17 ítems)');
    fireEvent.click(screen.getByText(/^Filtros/));
    expect(screen.getByText('Filtros').textContent).toBe('Filtros');
  });

  it('un vendedor guardado que ya no existe se ignora y el select queda en "Todos"', () => {
    localStorage.setItem('dp_filterVendedor', JSON.stringify('Persona que ya no existe'));
    montar('comprador');
    expect(selectVendedor().value).toBe('');
    expect(filas()).toHaveLength(10);
    expect(screen.getByText(/^Filtros/).textContent).toBe('Filtros');
  });

  it('un vendedor guardado que sí existe se aplica con rol comprador', () => {
    localStorage.setItem('dp_filterVendedor', JSON.stringify('Luis Pérez'));
    montar('comprador');
    expect(selectVendedor().value).toBe('Luis Pérez');
    expect(filas()).toHaveLength(3);
  });
});
