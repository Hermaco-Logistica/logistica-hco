// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../../firebase', () => ({ auth: { currentUser: { uid: 'u1', email: 'yo@hermaco.net' } }, db: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), updateDoc: vi.fn(), collection: vi.fn(), query: vi.fn(), where: vi.fn(), onSnapshot: vi.fn(() => () => {}) }));
vi.mock('../../utils/exportarExcel', () => ({ exportarTodosLosMovimientosExcel: vi.fn() }));

import { DetalleSolicitudesAnalisis as Lista } from './DetalleSolicitudesAnalisis';
import { MotivoAnulacionModal } from '../../components/MotivoAnulacionModal';
import { reiniciarCapasParaPruebas } from '../../components/filtros/capasAtras';

/**
 * Botón "Consulta" de las pestañas de decisión de la lista de solicitudes y su modal (F8d, commit 9a-bis): el número cuenta los ítems en decisión de la
 * solicitud (los que muestra el modal), el título del modal depende del tipo de decisión (venta perdida, rechazo, denegación o anulación; con tipos
 * mezclados dice "Motivos de decisión" y cada ítem lleva su propia etiqueta) y un ítem sin texto de motivo dice "Sin motivo registrado".
 */
const dia = (n) => new Date(Date.now() - n * 86400000);
const li = (desc, estadoItem, extra = {}) => ({ desc, marca: 'SCHNEIDER', cant: 1, precio: 10, fob: 10, ...(estadoItem ? { estadoItem } : {}), ...extra });
const sol = (id, estado, productos) => ({ id, correlativo: `RFQ-${id}`, cliente: 'Bombas del Sur', estado, vendedorNombre: 'Ana', tipo: 'RFQ', fechaS: dia(1), fechaCreacion: dia(1), productos });
const SEIS = ['uno', 'dos', 'tres', 'cuatro', 'cinco'].map((d) => li(d, 'Cotizado'));
const DATOS = [
  sol('0183', 'Cotizado Parcial', [...SEIS, li('seis', 'Venta Perdida')]), // 6 ítems y uno de venta perdida sin motivo
  sol('TRES', 'Cotizado', [li('a', 'Venta Perdida', { motivoVentaPerdida: { nombre: 'Precio' } }), li('b', 'Venta Perdida', { motivoVentaPerdida: { nombre: 'Precio' } }), li('c', 'Venta Perdida', { motivoVentaPerdida: 'Sin stock' })]),
  sol('MIX', 'Cotizado', [li('vp', 'Venta Perdida', { motivoVentaPerdida: { nombre: 'Precio' } }), li('re', 'Rechazado', { motivoRechazo: 'Oferta rechazada' })]),
  sol('REC', 'Cotizado', [li('r', 'Rechazado')]),
  sol('DEN', 'Cotizado', [li('d', 'Denegado')]),
  sol('ANU', 'Anulado', [li('x', 'Anulado')]),
  sol('PAR', 'Cotizado', [li('y', 'Anulado', { motivoAnulacion: 'Error de carga' }), li('z', 'Cotizado')])
];

const mm = (matches) => { window.matchMedia = () => ({ matches, addEventListener() {}, removeEventListener() {} }); };
const matchMediaOriginal = window.matchMedia;
const esperar = (ms = 80) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const abrir = (tab) => {
  sessionStorage.setItem('analisis_solicitudes_tab', JSON.stringify(tab));
  mm(false);
  return render(<MemoryRouter initialEntries={['/lista']}><Routes><Route path="/lista" element={<Lista role="comprador" solicitudes={DATOS} ordenesCompra={[]} />} /></Routes></MemoryRouter>);
};
const filaDe = (c) => [...document.querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes(c));
const botonConsulta = (c) => [...filaDe(c).querySelectorAll('button')].find((b) => /Consulta/.test(b.textContent));
const numero = (c) => botonConsulta(c).textContent.match(/\((\d+)\)/)[1];
const pulsar = async (c) => { fireEvent.click(botonConsulta(c)); await esperar(); };
const titulo = () => document.querySelector('[role="dialog"] h2, [role="dialog"] h3, h2')?.textContent;
const articulos = () => [...document.querySelectorAll('article')];

beforeEach(() => {
  sessionStorage.clear();
  globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
});
afterEach(async () => { cleanup(); await new Promise((r) => setTimeout(r, 40)); reiniciarCapasParaPruebas(); sessionStorage.clear(); window.matchMedia = matchMediaOriginal; });

describe('número del botón "Consulta": ítems en decisión', () => {
  it('"Ventas perdidas / rechazos": RFQ-0183 (6 ítems, uno de venta perdida sin motivo) dice "Consulta (1)", no "(0)"', async () => {
    abrir('ventas-perdidas');
    await esperar();
    expect(numero('RFQ-0183')).toBe('1');
  });

  it('"Ventas perdidas / rechazos": cuenta ítems, no motivos distintos (3 ítems con motivo repetido o en texto plano dan 3) y el rechazo suma', async () => {
    abrir('ventas-perdidas');
    await esperar();
    expect(numero('RFQ-TRES')).toBe('3');
    expect(numero('RFQ-MIX')).toBe('2');
    expect(numero('RFQ-REC')).toBe('1');
  });

  it('"Anuladas": el ítem anulado sin motivo cuenta 1', async () => {
    abrir('anuladas');
    await esperar();
    expect(numero('RFQ-ANU')).toBe('1');
  });

  it('"Anuladas parcial": cuenta el ítem anulado y no el cotizado', async () => {
    abrir('anuladas-parcial');
    await esperar();
    expect(numero('RFQ-PAR')).toBe('1');
  });

  it.each([['RFQ-0183', 1], ['RFQ-TRES', 3], ['RFQ-MIX', 2], ['RFQ-REC', 1]])('el número de %s coincide con los ítems que muestra el modal (%i)', async (correlativo, esperado) => {
    abrir('ventas-perdidas');
    await esperar();
    expect(Number(numero(correlativo))).toBe(esperado);
    await pulsar(correlativo);
    expect(articulos()).toHaveLength(esperado);
  });
});

describe('modal de Consulta: título por tipo de decisión y "Sin motivo registrado"', () => {
  it('RFQ-0183: "Motivo de venta perdida" y "Sin motivo registrado" (no "No se registró un motivo.")', async () => {
    abrir('ventas-perdidas');
    await esperar();
    await pulsar('RFQ-0183');
    expect(titulo()).toBe('Motivo de venta perdida');
    expect(document.body.textContent).toContain('Sin motivo registrado');
    expect(document.body.textContent).not.toContain('No se registró un motivo');
  });

  it.each([
    ['RFQ-REC', 'ventas-perdidas', 'Motivo de rechazo'],
    ['RFQ-DEN', 'ventas-perdidas', 'Motivo de denegación'],
    ['RFQ-ANU', 'anuladas', 'Motivo de anulación'],
    ['RFQ-PAR', 'anuladas-parcial', 'Motivo de anulación']
  ])('%s en "%s": título y etiqueta del bloque "%s"', async (correlativo, tab, esperado) => {
    abrir(tab);
    await esperar();
    await pulsar(correlativo);
    expect(titulo()).toBe(esperado);
    expect(document.body.textContent).toContain(esperado);
  });

  it.each([
    ['RFQ-REC', 'ventas-perdidas'], ['RFQ-DEN', 'ventas-perdidas'], ['RFQ-ANU', 'anuladas']
  ])('%s sin texto de motivo dice "Sin motivo registrado"', async (correlativo, tab) => {
    abrir(tab);
    await esperar();
    await pulsar(correlativo);
    expect(document.body.textContent).toContain('Sin motivo registrado');
    expect(document.body.textContent).not.toContain('No se registró un motivo');
  });

  it('un ítem con motivo lo muestra tal cual (también el motivo de venta perdida en texto plano)', async () => {
    abrir('ventas-perdidas');
    await esperar();
    await pulsar('RFQ-TRES');
    expect(document.body.textContent).toContain('Sin stock');
    expect(document.body.textContent).toContain('Precio');
    expect(document.body.textContent).not.toContain('Sin motivo registrado');
  });

  it('tipos mezclados en la misma solicitud: el título dice "Motivos de decisión" y cada ítem lleva la etiqueta de su tipo', async () => {
    abrir('ventas-perdidas');
    await esperar();
    await pulsar('RFQ-MIX');
    expect(titulo()).toBe('Motivos de decisión');
    expect(articulos()).toHaveLength(2);
    expect(articulos()[0].textContent).toContain('Motivo de venta perdida');
    expect(articulos()[1].textContent).toContain('Motivo de rechazo');
  });
});

describe('MotivoAnulacionModal sin tipoDecision (uso anterior)', () => {
  it('un registro Denegado sin tipoDecision se titula "Motivo de denegación"; otro sin tipo y sin estado, "Motivo de anulación"', () => {
    render(<MotivoAnulacionModal movimientos={[{ idMov: 'a-0', producto: 'p', estado: 'Denegado', motivoAnulacion: 'x' }]} onClose={() => {}} />);
    expect(document.body.textContent).toContain('Motivo de denegación');
    cleanup();
    render(<MotivoAnulacionModal movimientos={[{ idMov: 'a-0', producto: 'p', motivoAnulacion: 'x' }]} onClose={() => {}} />);
    expect(document.body.textContent).toContain('Motivo de anulación');
  });
});
