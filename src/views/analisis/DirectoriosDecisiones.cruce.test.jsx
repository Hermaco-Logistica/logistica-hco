// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../../firebase', () => ({ auth: { currentUser: { uid: 'u1', email: 'yo@hermaco.net' } }, db: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), updateDoc: vi.fn(), collection: vi.fn(), query: vi.fn(), where: vi.fn(), onSnapshot: vi.fn(() => () => {}) }));
vi.mock('../../utils/exportarExcel', () => ({ exportarMovimientosExcel: vi.fn(), exportarTodosLosMovimientosExcel: vi.fn(), extraerTodosLosMovimientos: vi.fn(() => []) }));

import { DetalleClientesAnalisis } from './DetalleClientesAnalisis';
import { DetalleVendedoresAnalisis } from './DetalleVendedoresAnalisis';
import { DetalleProductosAnalisis } from './DetalleProductosAnalisis';
import { DetalleClienteHistorial } from './DetalleClienteHistorial';
import { DetalleVendedorHistorial } from './DetalleVendedorHistorial';
import { DetalleProductoHistorial } from './DetalleProductoHistorial';
import { reiniciarCapasParaPruebas } from '../../components/filtros/capasAtras';
import { reiniciarPopoverUnico } from '../../utils/popoverUnico';

/**
 * Cruce Directorio ↔ lista de decisión (F8d, commit 9a): el botón "Ventas perdidas", "Rechazos" o "Anulaciones" de cada Directorio (Clientes, Vendedores
 * y Productos) abre la vista /anulados?decision=... del Historial, y esa lista tiene tantos ítems como la cifra del botón, con los mismos filtros.
 * Los dos lados usan la regla única (`estadoFinalItem`). Un solo producto ("bomba") aparece en todas las solicitudes para que el Historial de Producto,
 * que agrupa por SKU, vea los mismos ítems que el de Cliente y el de Vendedor.
 *
 *  A raíz con motivoVentaPerdida y un ítem Pedido            → ganado: no es venta perdida
 *  B raíz con motivoVentaPerdida y un ítem Cancelado         → rechazo
 *  C ítem Pedido con motivoVentaPerdida suelto               → ganado con dato a revisar: no es venta perdida
 *  D ítem Cotizado con motivoAnulacion                       → anulado (la regla única lo cuenta; la anterior solo miraba estadoItem === 'Anulado')
 *  E ítem Venta Perdida                                      → venta perdida
 *  F solicitud Pedido con un ítem Venta Perdida              → venta perdida
 *  G solicitud Venta Perdida con un ítem sin estadoItem      → venta perdida (hereda el estado de la solicitud)
 *  H ítem Anulado                                            → anulado
 *  I ítem Pedido en la raíz Anulado                          → ganado (el estado propio manda)
 * Esperado: 3 ventas perdidas (E, F, G), 1 rechazo (B) y 2 anulaciones (D, H).
 */
const dia = (n) => new Date(Date.now() - n * 86400000);
const MOTIVO = { nombre: 'Precio alto', codigo: 'PRECIO', categoria: 'Precio' };
const li = (estadoItem, extra = {}) => ({ desc: 'bomba', marca: 'X', cant: 1, precio: 10, fob: 10, ...(estadoItem ? { estadoItem } : {}), ...extra });
const sol = (id, estado, productos, extra = {}) => ({
  id, correlativo: `RFQ-${id}`, cliente: 'Bombas del Sur', estado, vendedorNombre: 'Ana', vendedorId: 'u1', tipo: 'RFQ', fechaS: dia(1), fechaCreacion: dia(1), modalidad: 'Aéreo', productos, ...extra
});
const DATOS = [
  sol('A', 'Cotizado', [li('Pedido')], { motivoVentaPerdida: MOTIVO }),
  sol('B', 'Cotizado', [li('Cancelado')], { motivoVentaPerdida: MOTIVO }),
  sol('C', 'Pedido', [li('Pedido', { motivoVentaPerdida: MOTIVO })]),
  sol('D', 'Cotizado', [li('Cotizado', { motivoAnulacion: 'Cliente desistió' })]),
  sol('E', 'Cotizado', [li('Venta Perdida', { motivoVentaPerdida: MOTIVO })]),
  sol('F', 'Pedido', [li('Venta Perdida', { motivoVentaPerdida: MOTIVO })]),
  sol('G', 'Venta Perdida', [li(null)], { motivoVentaPerdida: MOTIVO }),
  sol('H', 'Cotizado', [li('Anulado', { motivoAnulacion: 'Duplicada' })]),
  sol('I', 'Anulado', [li('Pedido')])
];
const ESPERADO = { 'Ventas perdidas': 3, Rechazos: 1, Anulaciones: 2 };

const mm = (matches) => { window.matchMedia = () => ({ matches, addEventListener() {}, removeEventListener() {} }); };
const matchMediaOriginal = window.matchMedia;
const esperar = (ms = 80) => new Promise((r) => setTimeout(r, ms));
const guardar = (clave, valor) => sessionStorage.setItem(clave, JSON.stringify(valor));
const columna = (nombre) => [...document.querySelectorAll('thead th')].findIndex((th) => th.textContent.trim() === nombre);
const filas = () => [...document.querySelectorAll('table tbody tr')];

const ENTIDADES = {
  Clientes: {
    Directorio: DetalleClientesAnalisis, historial: DetalleClienteHistorial, ruta: '/analisis/clientes', rutaHistorial: '/analisis/cliente/:clienteId/anulados', nombre: 'Bombas del Sur'
  },
  Vendedores: {
    Directorio: DetalleVendedoresAnalisis, historial: DetalleVendedorHistorial, ruta: '/analisis/vendedores', rutaHistorial: '/analisis/vendedor/:vendedorId/anulados', nombre: 'Ana'
  },
  Productos: {
    Directorio: DetalleProductosAnalisis, historial: DetalleProductoHistorial, ruta: '/analisis/productos', rutaHistorial: '/analisis/producto/:productId/anulados', nombre: 'bomba'
  }
};

const montar = (clave, solicitudes = DATOS) => {
  const { Directorio, historial: Historial, ruta, rutaHistorial } = ENTIDADES[clave];
  mm(false);
  const props = { role: 'comprador', solicitudes, ordenesCompra: [] };
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path={ruta} element={<Directorio {...props} />} />
        <Route path={rutaHistorial} element={<Historial {...props} soloAnulados />} />
      </Routes>
    </MemoryRouter>
  );
};
const filaDe = (clave) => filas().find((tr) => [...tr.querySelectorAll('td')].some((td) => td.textContent.toLowerCase().includes(ENTIDADES[clave].nombre.toLowerCase())));
const botonDe = (clave, nombreColumna) => filaDe(clave).querySelectorAll('td')[columna(nombreColumna)].querySelector('button');

beforeEach(() => {
  sessionStorage.clear();
  globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
});
afterEach(() => { cleanup(); reiniciarCapasParaPruebas(); reiniciarPopoverUnico(); sessionStorage.clear(); window.matchMedia = matchMediaOriginal; });

describe.each(Object.keys(ENTIDADES))('Directorio de %s: la lista que abre cada botón tiene tantos ítems como su cifra', (clave) => {
  it.each(Object.entries(ESPERADO))('"%s": la columna dice %i y la lista abierta por el botón tiene esos ítems', async (columnaNombre, esperado) => {
    montar(clave);
    await esperar();
    const boton = botonDe(clave, columnaNombre);
    expect(boton.textContent.trim()).toBe(String(esperado));
    fireEvent.click(boton);
    await esperar();
    expect(filas()).toHaveLength(esperado);
  });

  it('las tres listas juntas muestran exactamente B, D, E, F, G y H: A, C e I (ganados) no aparecen', async () => {
    const vistos = new Set();
    for (const columnaNombre of Object.keys(ESPERADO)) {
      montar(clave);
      await esperar();
      fireEvent.click(botonDe(clave, columnaNombre));
      await esperar();
      filas().forEach((tr) => {
        const correlativo = tr.textContent.match(/RFQ-[A-Z]/)?.[0];
        if (correlativo) vistos.add(correlativo);
      });
      cleanup();
    }
    expect([...vistos].sort()).toEqual(['RFQ-B', 'RFQ-D', 'RFQ-E', 'RFQ-F', 'RFQ-G', 'RFQ-H']);
  });

  it('con el filtro de vendedor del dashboard, la cifra y la lista siguen coincidiendo', async () => {
    guardar('analisis_vendedor_filter', 'Ana');
    const otro = [sol('J', 'Cotizado', [li('Venta Perdida', { motivoVentaPerdida: MOTIVO })], { vendedorNombre: 'Luis', vendedorId: 'u2' })];
    montar(clave, [...DATOS, ...otro]);
    await esperar();
    const boton = botonDe(clave, 'Ventas perdidas');
    const cifra = Number(boton.textContent.trim());
    expect(cifra).toBe(3);
    fireEvent.click(boton);
    await esperar();
    expect(filas()).toHaveLength(cifra);
  });
});
