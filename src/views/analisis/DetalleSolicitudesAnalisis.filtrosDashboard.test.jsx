// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../utils/exportarExcel', () => ({ exportarTodosLosMovimientosExcel: vi.fn() }));
// La fase de seguimiento se declara en el dato (`fase`); el resto del módulo es el real.
vi.mock('../../utils/faseSeguimiento', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, obtenerFaseSolicitudCacheada: (s) => (s.fase ? { fase: s.fase } : null) };
});

import { DetalleSolicitudesAnalisis as Vista } from './DetalleSolicitudesAnalisis';
import { exportarTodosLosMovimientosExcel } from '../../utils/exportarExcel';
import { FASES_SEGUIMIENTO } from '../../utils/faseSeguimiento';
import { RESULTADO_SOLICITUD } from '../../utils/resultadoSolicitud';
import { reiniciarCapasParaPruebas } from '../../components/filtros/capasAtras';

/**
 * Lista de solicitudes (F8d, commit 12): aplica los filtros "Resultado" y "Seguimiento" del dashboard (claves de sesión `analisis_resultado_filter` y
 * `analisis_seguimiento_filter`) en todas las pestañas, avisa cuáles están activos y "Quitar filtros" los limpia de la sesión.
 */
const FASE = Object.keys(FASES_SEGUIMIENTO)[0];
const dia = (n) => new Date(Date.now() - n * 86400000);
const item = (estadoItem) => ({ desc: 'a', marca: 'X', cant: 1, estadoItem, precio: 10, fob: 10 });
const sol = (id, estado, productos, extra = {}) => ({ id, correlativo: `RFQ-${id}`, cliente: 'Bombas del Sur', estado, vendedorNombre: 'Ana', tipo: 'RFQ', fechaS: dia(1), fechaCreacion: dia(1), productos, ...extra });
const DATOS = [
  sol('1', 'Pedido', [item('Pedido')]), // Ganada
  sol('2', 'Pedido', [item('Pedido')], { fase: FASE }), // Ganada y en seguimiento
  sol('3', 'Cotizado', [item('Cotizado')]), // En curso
  sol('4', 'Cotizado', [item('Cotizado')], { fase: FASE }), // En curso y en seguimiento
  sol('5', 'Venta Perdida', [item('Venta Perdida')]), // Venta perdida
  sol('6', 'Anulado', [item('Anulado')]), // Anulada
  sol('7', 'Cotizado', [item('Cotizado')], { resultado: 'Ganada' }) // guardado desfasado: sus ítems dicen En curso
];

const mm = (matches) => { window.matchMedia = () => ({ matches, addEventListener() {}, removeEventListener() {} }); };
const matchMediaOriginal = window.matchMedia;
const esperar = (ms = 80) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const montar = (solicitudes = DATOS) => { mm(false); return render(<MemoryRouter><Vista role="comprador" solicitudes={solicitudes} ordenesCompra={[]} /></MemoryRouter>); };
const correlativos = () => [...document.querySelectorAll('tbody tr')].map((tr) => tr.textContent.match(/RFQ-\d+/)?.[0]).filter(Boolean).sort();
const aviso = () => screen.queryByText(/Filtros del dashboard activos/);
const guardar = (clave, valor) => sessionStorage.setItem(clave, JSON.stringify(valor));
const guardado = (clave) => JSON.parse(sessionStorage.getItem(clave));

beforeEach(() => { sessionStorage.clear(); Element.prototype.scrollIntoView = vi.fn(); window.scrollTo = vi.fn(); exportarTodosLosMovimientosExcel.mockClear(); });
afterEach(async () => { cleanup(); await new Promise((r) => setTimeout(r, 40)); reiniciarCapasParaPruebas(); window.matchMedia = matchMediaOriginal; });

describe('lista de solicitudes con los filtros del dashboard', () => {
  it('sin filtros del dashboard muestra todo y no pinta el aviso', async () => {
    montar();
    await esperar();
    expect(correlativos()).toEqual(['RFQ-1', 'RFQ-2', 'RFQ-3', 'RFQ-4', 'RFQ-5', 'RFQ-6', 'RFQ-7']);
    expect(aviso()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Quitar filtros' })).toBeNull();
  });

  it('"Resultado" filtra con el resultado calculado por ítems (también en "Todas") y no lee el guardado', async () => {
    guardar('analisis_resultado_filter', RESULTADO_SOLICITUD.GANADA);
    montar();
    await esperar();
    expect(correlativos()).toEqual(['RFQ-1', 'RFQ-2']); // la 7 dice Ganada guardada pero sus ítems están en curso
    cleanup();
    guardar('analisis_resultado_filter', RESULTADO_SOLICITUD.EN_CURSO);
    montar();
    await esperar();
    expect(correlativos()).toEqual(['RFQ-3', 'RFQ-4', 'RFQ-7']);
  });

  it('"Seguimiento" filtra por la fase en "Todas": "todas" y una fase concreta', async () => {
    guardar('analisis_seguimiento_filter', 'todas');
    montar();
    await esperar();
    expect(correlativos()).toEqual(['RFQ-2', 'RFQ-4']);
    cleanup();
    guardar('analisis_seguimiento_filter', FASE);
    montar();
    await esperar();
    expect(correlativos()).toEqual(['RFQ-2', 'RFQ-4']);
  });

  it('los dos filtros juntos dejan lo que cumple ambos', async () => {
    guardar('analisis_resultado_filter', RESULTADO_SOLICITUD.EN_CURSO);
    guardar('analisis_seguimiento_filter', 'todas');
    montar();
    await esperar();
    expect(correlativos()).toEqual(['RFQ-4']);
  });

  it('el aviso dice los filtros activos con el texto del dashboard y trae "Quitar filtros"', async () => {
    guardar('analisis_resultado_filter', RESULTADO_SOLICITUD.GANADA);
    guardar('analisis_seguimiento_filter', 'todas');
    montar();
    await esperar();
    expect(aviso().textContent.replace(/\s+/g, ' ').trim()).toBe('Filtros del dashboard activos: Resultado: Ganada · Seguimiento: En seguimiento (todas)');
    expect(screen.getByRole('button', { name: 'Quitar filtros' })).toBeTruthy();
  });

  it('"Quitar filtros" limpia las dos claves de sesión y vuelve todas las filas', async () => {
    guardar('analisis_resultado_filter', RESULTADO_SOLICITUD.GANADA);
    guardar('analisis_seguimiento_filter', 'todas');
    montar();
    await esperar();
    expect(correlativos()).toEqual(['RFQ-2']);
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }));
    await esperar();
    expect(correlativos()).toEqual(['RFQ-1', 'RFQ-2', 'RFQ-3', 'RFQ-4', 'RFQ-5', 'RFQ-6', 'RFQ-7']);
    expect(aviso()).toBeNull();
    expect(guardado('analisis_resultado_filter')).toBe('');
    expect(guardado('analisis_seguimiento_filter')).toBe('');
  });

  it('"Quitar filtros" no toca el período, el vendedor ni el cliente guardados', async () => {
    guardar('analisis_resultado_filter', RESULTADO_SOLICITUD.GANADA);
    guardar('analisis_vendedor_filter', 'Ana');
    guardar('analisis_cliente_search', 'bombas');
    montar();
    await esperar();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }));
    await esperar();
    expect(guardado('analisis_vendedor_filter')).toBe('Ana');
    expect(guardado('analisis_cliente_search')).toBe('bombas');
  });

  it('un valor viejo del filtro "Resultado" o "Seguimiento" se descarta: no filtra, no avisa y se limpia de la sesión', async () => {
    guardar('analisis_resultado_filter', 'completo');
    guardar('analisis_seguimiento_filter', 'zzz');
    montar();
    await esperar();
    expect(correlativos()).toHaveLength(7);
    expect(aviso()).toBeNull();
    expect(guardado('analisis_resultado_filter')).toBe('');
    expect(guardado('analisis_seguimiento_filter')).toBe('');
  });

  it('se aplica junto con la pestaña: "Resultado: Ganada" en la pestaña Anuladas no deja filas', async () => {
    guardar('analisis_resultado_filter', RESULTADO_SOLICITUD.GANADA);
    guardar('analisis_solicitudes_tab', 'anuladas');
    montar();
    await esperar();
    expect(correlativos()).toEqual([]);
    expect(aviso()).not.toBeNull();
  });

  it('"Quitar filtros" vuelve a la página 1 (con 12 filas filtradas en 2 páginas, estando en la 2)', async () => {
    const MUCHAS = Array.from({ length: 12 }, (_, i) => sol(`G${i}`, 'Pedido', [item('Pedido')], { fechaS: dia(1 + i * 0.01), fechaCreacion: dia(1 + i * 0.01) }));
    guardar('analisis_resultado_filter', RESULTADO_SOLICITUD.GANADA);
    montar([...MUCHAS, ...DATOS]);
    await esperar();
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await esperar();
    expect(screen.getByText(/Página 2 de 2/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }));
    await esperar();
    expect(screen.getByText(/Página 1 de 2/)).toBeTruthy();
  });

  it('el Excel de movimientos lleva los filtros del dashboard en su rótulo y exporta solo la lista filtrada', async () => {
    guardar('analisis_resultado_filter', RESULTADO_SOLICITUD.GANADA);
    guardar('analisis_seguimiento_filter', 'todas');
    montar();
    await esperar();
    fireEvent.click(screen.getByRole('button', { name: /Exportar movimientos/ }));
    const [lista, , , opciones] = exportarTodosLosMovimientosExcel.mock.calls[0];
    expect(lista.map((s) => s.correlativo)).toEqual(['RFQ-2']);
    expect(opciones.periodoLabel).toBe('Pestaña: TODAS LAS SOLICITUDES | Resultado: Ganada | Seguimiento: En seguimiento (todas)');
  });
});
