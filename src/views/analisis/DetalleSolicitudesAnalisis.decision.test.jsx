// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../../firebase', () => ({ auth: { currentUser: { uid: 'u1', email: 'yo@hermaco.net' } }, db: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), updateDoc: vi.fn(), collection: vi.fn(), query: vi.fn(), where: vi.fn(), onSnapshot: vi.fn(() => () => {}) }));
vi.mock('../../utils/exportarExcel', () => ({ exportarTodosLosMovimientosExcel: vi.fn() }));

import { DetalleSolicitudesAnalisis as Lista } from './DetalleSolicitudesAnalisis';
import { reiniciarCapasParaPruebas } from '../../components/filtros/capasAtras';

/**
 * Pestañas de anuladas de la lista de solicitudes (F8d, commit 9a): el motivo y la consulta cuentan los ítems con la regla única (`estadoFinalItem`).
 * La pertenencia de la solicitud a la pestaña sigue por el estado guardado: "Anuladas" es `estado === 'Anulado'` y "Anuladas parcial" es una
 * solicitud no Anulada con algún ítem `estadoItem === 'Anulado'`.
 */
const dia = (n) => new Date(Date.now() - n * 86400000);
const li = (estadoItem, extra = {}) => ({ desc: 'bomba', marca: 'X', cant: 1, precio: 10, fob: 10, ...(estadoItem ? { estadoItem } : {}), ...extra });
const sol = (id, estado, productos) => ({ id, correlativo: `RFQ-${id}`, cliente: 'Bombas del Sur', estado, vendedorNombre: 'Ana', tipo: 'RFQ', fechaS: dia(1), fechaCreacion: dia(1), productos });
const DATOS = [
  // Anulada con el ítem sin estadoItem y con motivo: hereda el estado de la solicitud (la regla anterior no lo contaba)
  sol('Z', 'Anulado', [li(null, { motivoAnulacion: 'Cliente desistió' })]),
  // Anulada con un ítem Cotizado con motivo de anulación suelto y otro Pedido: cuenta el primero
  sol('Y', 'Anulado', [li('Cotizado', { motivoAnulacion: 'Duplicada' }), li('Pedido', { motivoAnulacion: 'Suelto' })]),
  // Parcial: un ítem Anulado y uno de venta perdida (no es de esta pestaña)
  sol('P', 'Cotizado', [li('Anulado', { motivoAnulacion: 'Error de carga' }), li('Venta Perdida', { motivoVentaPerdida: { nombre: 'Precio alto' } })]),
  // Ventas perdidas / rechazos: una venta perdida, un rechazo y un Pedido con la bandera de venta perdida en la raíz (no cuenta)
  sol('V', 'Cotizado', [li('Venta Perdida', { motivoVentaPerdida: { nombre: 'Sin stock' } }), li('Cancelado', { motivoRechazo: 'Oferta rechazada' }), li('Pedido', { motivoVentaPerdida: { nombre: 'Suelto' } })])
];

const mm = (matches) => { window.matchMedia = () => ({ matches, addEventListener() {}, removeEventListener() {} }); };
const matchMediaOriginal = window.matchMedia;
const esperar = (ms = 80) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const abrir = (tab) => {
  sessionStorage.setItem('analisis_solicitudes_tab', JSON.stringify(tab));
  mm(false);
  return render(<MemoryRouter initialEntries={['/lista']}><Routes><Route path="/lista" element={<Lista role="comprador" solicitudes={DATOS} ordenesCompra={[]} />} /></Routes></MemoryRouter>);
};
const filas = () => [...document.querySelectorAll('tbody tr')].filter((tr) => /RFQ-[A-Z]/.test(tr.textContent));
const filaDe = (c) => filas().find((tr) => tr.textContent.includes(c));
const consulta = (c) => filaDe(c).textContent.match(/Consulta\s*\((\d+)\)/)?.[1];

beforeEach(() => {
  sessionStorage.clear();
  globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
});
afterEach(async () => { cleanup(); await new Promise((r) => setTimeout(r, 40)); reiniciarCapasParaPruebas(); sessionStorage.clear(); window.matchMedia = matchMediaOriginal; });

describe('pestañas de anuladas: motivo y consulta con la regla única', () => {
  it('"Anuladas" lista las solicitudes Anuladas (por el estado guardado) y la consulta cuenta el ítem que hereda la anulación y el Cotizado con motivo, no el Pedido', async () => {
    abrir('anuladas');
    await esperar();
    expect(filas().map((tr) => tr.textContent.match(/RFQ-[A-Z]/)[0]).sort()).toEqual(['RFQ-Y', 'RFQ-Z']);
    expect(consulta('RFQ-Z')).toBe('1');
    expect(consulta('RFQ-Y')).toBe('1');
  });

  it('el modal de la consulta muestra el motivo del ítem que hereda la anulación y no el del Pedido', async () => {
    abrir('anuladas');
    await esperar();
    fireEvent.click(filaDe('RFQ-Y').querySelector('button[title="Consultar motivos de anulación"]'));
    await esperar();
    const modal = document.body.textContent;
    expect(modal).toContain('Duplicada');
    expect(modal).not.toContain('Suelto');
  });

  it('"Anuladas parcial" lista la solicitud por su estado guardado y la consulta cuenta solo el ítem Anulado, no el de venta perdida', async () => {
    abrir('anuladas-parcial');
    await esperar();
    expect(filas().map((tr) => tr.textContent.match(/RFQ-[A-Z]/)[0])).toEqual(['RFQ-P']);
    expect(consulta('RFQ-P')).toBe('1');
  });

  it('"Ventas perdidas / rechazos": la consulta cuenta la venta perdida y el rechazo, no el Pedido con motivo suelto, y las dos solicitudes de venta perdida aparecen', async () => {
    abrir('ventas-perdidas');
    await esperar();
    expect(filas().map((tr) => tr.textContent.match(/RFQ-[A-Z]/)[0]).sort()).toEqual(['RFQ-P', 'RFQ-V']);
    expect(consulta('RFQ-V')).toBe('2');
    fireEvent.click(filaDe('RFQ-V').querySelector('button[title="Consultar motivos de anulación"]'));
    await esperar();
    expect(document.body.textContent).toContain('Sin stock');
    expect(document.body.textContent).toContain('Oferta rechazada');
    expect(document.body.textContent).not.toContain('Suelto');
  });
});
