// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../../firebase', () => ({ auth: { currentUser: { uid: 'u1', email: 'yo@hermaco.net' } }, db: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), updateDoc: vi.fn(), collection: vi.fn(), query: vi.fn(), where: vi.fn(), onSnapshot: vi.fn(() => () => {}) }));
vi.mock('../../utils/exportarExcel', () => ({ exportarMovimientosExcel: vi.fn(), exportarTodosLosMovimientosExcel: vi.fn(), extraerTodosLosMovimientos: vi.fn(() => []) }));

import { AnalisisEstadisticas as Dashboard } from './AnalisisEstadisticas';
import { DetalleSolicitudesAnalisis as Lista } from './DetalleSolicitudesAnalisis';
import { DetalleClientesAnalisis as DirectorioClientes } from './DetalleClientesAnalisis';
import { reiniciarCapasParaPruebas } from '../../components/filtros/capasAtras';
import { reiniciarPopoverUnico } from '../../utils/popoverUnico';
import { reiniciarObservadorVisible } from '../../utils/observadorVisible';
import { PED_0020 } from '../../utils/casosMetricas.fixtures';

/**
 * Fila "Ventas Perdidas / Rechazos" del dashboard, su pestaña en la lista de solicitudes y la columna "Ítems en venta perdida" del KPI rotativo (F8d,
 * commit 7): las tres leen la regla única (`estadoFinalItem`) y con los mismos filtros dan los mismos números. La fila dice "N ítems en M solicitudes" y ya
 * no lleva el porcentaje ítems ÷ solicitudes.
 *
 * Datos (precio 10 por unidad), todos del vendedor "Ana" salvo que se diga otra cosa:
 *  RFQ-A: bandera de venta perdida en la raíz y un solo ítem Pedido → cuenta 0 (la regla anterior contaba 1 venta perdida)
 *  RFQ-B: un ítem Denegado → 1 rechazo
 *  RFQ-C: un pedido aprobado sin notificar (PED-0020) → 0
 *  RFQ-D: un ítem de venta perdida (motivo "Precio") y otro Cancelado (motivo "Residuo") → 2 ítems en 1 solicitud
 * Total: 3 ítems (1 venta perdida y 2 rechazos) en 2 solicitudes (B y D). La regla anterior daba 4 ítems en 3 solicitudes (ANTERIOR, medido contra ella).
 */
const dia = (n) => new Date(Date.now() - n * 86400000);
const l = (desc, estadoItem, extra = {}) => ({ desc, marca: 'X', cant: 1, estadoItem, precio: 10, fob: 10, ...extra });
const s = (id, estado, productos, extra = {}) => ({
  id, correlativo: `RFQ-${id}`, cliente: 'Bombas del Sur', estado, vendedorNombre: 'Ana', vendedorId: 'u1', vendedorEmail: 'ana@hermaco.net', tipo: 'RFQ',
  fechaS: dia(1), fechaCreacion: dia(1), modalidad: 'Aéreo', productos, ...extra
});
const A = s('A', 'Pedido', [l('bomba', 'Pedido')], { motivoVentaPerdida: { nombre: 'Precio' } });
const B = s('B', 'Denegado', [l('codo', 'Denegado')]);
const C = { ...PED_0020, vendedorNombre: 'Ana', fechaS: dia(1), fechaCreacion: dia(1) };
const D = s('D', 'Pedido Parcial', [l('tubo', 'Venta Perdida', { motivoVentaPerdida: { nombre: 'Precio' } }), l('valvula', 'Cancelado', { motivoRechazo: 'Residuo' })]);
const DATOS = [A, B, C, D];
const ANTERIOR = { items: 4, solicitudes: 3 };

const mm = (matches) => { window.matchMedia = () => ({ matches, addEventListener() {}, removeEventListener() {} }); };
const matchMediaOriginal = window.matchMedia;
const esperar = (ms = 80) => new Promise((r) => setTimeout(r, ms));
const guardar = (clave, valor) => sessionStorage.setItem(clave, JSON.stringify(valor));
const montarDashboard = (solicitudes, { movil = false } = {}) => {
  window.innerWidth = movil ? 400 : 1280;
  mm(movil);
  return render(<MemoryRouter><Dashboard role="comprador" solicitudes={solicitudes} ordenesCompra={[]} /></MemoryRouter>);
};
const montarLista = (solicitudes, tab = 'ventas-perdidas') => {
  window.innerWidth = 1280;
  mm(false);
  return render(
    <MemoryRouter initialEntries={[`/analisis/solicitudes/${tab}`]}>
      <Routes><Route path="/analisis/solicitudes/:tipoEstado" element={<Lista role="comprador" solicitudes={solicitudes} ordenesCompra={[]} />} /></Routes>
    </MemoryRouter>
  );
};
const montarDirectorio = (solicitudes) => {
  window.innerWidth = 1280;
  mm(false);
  return render(<MemoryRouter><DirectorioClientes role="comprador" solicitudes={solicitudes} ordenesCompra={[]} /></MemoryRouter>);
};
const filaFlujo = () => [...document.querySelectorAll('span')].find((x) => x.textContent.trim() === 'Ventas Perdidas / Rechazos').closest('div.cursor-pointer');
const subtextoFila = () => [...filaFlujo().querySelectorAll('span, p')].find((e) => e.children.length === 0 && /ítems? en/.test(e.textContent)).textContent;
const numeroFila = () => Number(filaFlujo().querySelector('span.font-mono').textContent);
const filasLista = () => [...document.querySelectorAll('table tbody tr')];
const correlativos = () => filasLista().map((tr) => tr.querySelector('td').textContent.trim()).sort();
const tarjeta = (etiqueta) => [...document.querySelectorAll('span')].find((x) => x.textContent.trim() === etiqueta && x.className.includes('uppercase'))?.closest('div.rounded-xl');
const valorTarjeta = (etiqueta) => Number(tarjeta(etiqueta).querySelector('span.font-mono.text-xl').textContent);
const verVentasPerdidas = async () => { fireEvent.click(screen.getByRole('button', { name: 'Ventas perdidas' })); await esperar(); };

beforeEach(() => {
  sessionStorage.clear();
  globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
});
afterEach(() => { cleanup(); reiniciarCapasParaPruebas(); reiniciarPopoverUnico(); reiniciarObservadorVisible(); sessionStorage.clear(); window.matchMedia = matchMediaOriginal; });

describe('Fila "Ventas Perdidas / Rechazos" del dashboard', () => {
  it('cuenta ítems con la regla única: 3 ítems en 2 solicitudes (no los 4 en 3 de la regla anterior)', async () => {
    montarDashboard(DATOS);
    await esperar();
    expect(numeroFila()).toBe(3);
    expect(numeroFila()).not.toBe(ANTERIOR.items);
    expect(subtextoFila()).toBe('3 ítems en 2 solicitudes');
    expect(subtextoFila()).not.toContain(`${ANTERIOR.solicitudes} solicitudes`);
  });

  it('la bandera de venta perdida en la raíz con un solo ítem Pedido cuenta 0', async () => {
    montarDashboard([A]);
    await esperar();
    expect(numeroFila()).toBe(0);
    expect(subtextoFila()).toBe('0 ítems en 0 solicitudes');
  });

  it('un ítem Denegado cuenta como rechazo (1 ítem en 1 solicitud)', async () => {
    montarDashboard([B]);
    await esperar();
    expect(numeroFila()).toBe(1);
    expect(subtextoFila()).toBe('1 ítem en 1 solicitud');
  });

  it('un pedido aprobado sin notificar (PED-0020) no cuenta', async () => {
    montarDashboard([C]);
    await esperar();
    expect(numeroFila()).toBe(0);
  });

  it('una solicitud con un ítem de venta perdida y otro de rechazo cuenta 2 ítems y 1 solicitud', async () => {
    montarDashboard([D]);
    await esperar();
    expect(numeroFila()).toBe(2);
    expect(subtextoFila()).toBe('2 ítems en 1 solicitud');
  });

  it('el title del subtexto separa ventas perdidas y rechazos', async () => {
    montarDashboard(DATOS);
    await esperar();
    const sub = [...filaFlujo().querySelectorAll('span')].find((e) => /ítems en/.test(e.textContent));
    expect(sub.getAttribute('title')).toBe('1 ventas perdidas · 2 rechazos');
  });

  it('ya no lleva el porcentaje ítems ÷ solicitudes: ni etiqueta con "%" ni barra proporcional; la barra queda llena y reparte venta perdida y rechazo', async () => {
    const muchas = Array.from({ length: 3 }, (_, i) => s(`m${i}`, 'Venta Perdida', [l('a', 'Venta Perdida'), l('b', 'Venta Perdida'), l('c', 'Venta Perdida')]));
    montarDashboard(muchas); // 9 ítems en 3 solicitudes: antes 300 %
    await esperar();
    const fila = filaFlujo();
    expect(fila.textContent).not.toMatch(/%/);
    expect(fila.querySelectorAll('div.pointer-events-none')).toHaveLength(0); // sin las marcas de escala 25 / 50 / 75 %
    expect(numeroFila()).toBe(9);
    expect(fila.querySelector('div.relative.z-10').style.width).toBe('100%');
    expect(fila.querySelectorAll('div.relative.z-10 > div[title]')).toHaveLength(1);
    expect(fila.querySelector('div.relative.z-10 > div[title]').getAttribute('title')).toBe('9 ventas perdidas');
  });

  it('la barra reparte venta perdida y rechazo, con el title de cada segmento', async () => {
    montarDashboard(DATOS); // 1 venta perdida y 2 rechazos
    await esperar();
    const segmentos = [...filaFlujo().querySelectorAll('div.relative.z-10 > div[title]')].map((e) => e.getAttribute('title'));
    expect(segmentos).toEqual(['1 ventas perdidas', '2 rechazos']);
  });

  it('las demás filas del flujo conservan su porcentaje', async () => {
    montarDashboard(DATOS);
    await esperar();
    const anuladas = [...document.querySelectorAll('span')].find((x) => x.textContent.trim() === 'Anuladas').closest('div.cursor-pointer');
    expect(anuladas.textContent).toMatch(/\d+(\.\d)?%/);
  });

  it('móvil: la misma fila dice lo mismo, sin porcentaje', async () => {
    montarDashboard(DATOS, { movil: true });
    await esperar();
    expect(subtextoFila()).toBe('3 ítems en 2 solicitudes');
    expect(filaFlujo().textContent).not.toMatch(/%/);
    expect(numeroFila()).toBe(3);
  });

  it('móvil: la barra queda llena (100 %), sin marcas de escala, con el title del subtexto y de cada segmento', async () => {
    const muchas = Array.from({ length: 3 }, (_, i) => s(`m${i}`, 'Venta Perdida', [l('a', 'Venta Perdida'), l('b', 'Venta Perdida'), l('c', 'Venta Perdida')]));
    montarDashboard([...muchas, B], { movil: true });
    await esperar();
    const fila = filaFlujo();
    expect(fila.querySelector('div.relative.z-10').style.width).toBe('100%');
    expect(fila.querySelectorAll('div.pointer-events-none')).toHaveLength(0);
    expect(fila.querySelector('p[title]').getAttribute('title')).toBe('9 ventas perdidas · 1 rechazos');
    expect([...fila.querySelectorAll('div.relative.z-10 > div[title]')].map((e) => e.getAttribute('title'))).toEqual(['9 ventas perdidas', '1 rechazos']);
  });
});

describe('Pestaña "Ventas perdidas / rechazos" de la lista de solicitudes', () => {
  it('lista las solicitudes con al menos un ítem en venta perdida o rechazo: B y D, no A (bandera en la raíz) ni C (sin notificar)', async () => {
    montarLista(DATOS);
    await esperar();
    expect(correlativos()).toEqual(['RFQ-B', 'RFQ-D']);
  });

  it('el contador y la fila del dashboard dan el mismo número de solicitudes', async () => {
    montarLista(DATOS);
    await esperar();
    const solicitudesLista = filasLista().length;
    cleanup();
    montarDashboard(DATOS);
    await esperar();
    expect(subtextoFila()).toBe(`3 ítems en ${solicitudesLista} solicitudes`);
  });

  it('los motivos salen de la misma regla: D tiene 2 ítems (Precio y Residuo), B uno sin motivo ("Sin motivo registrado") y A no está', async () => {
    montarLista(DATOS);
    await esperar();
    const fila = (c) => filasLista().find((tr) => tr.textContent.includes(c));
    const consulta = (c) => fila(c).querySelector('button[title="Consultar motivos de anulación"]');
    expect(consulta('RFQ-D').textContent).toContain('(2)');
    expect(consulta('RFQ-B').textContent).toContain('(1)'); // el número cuenta ítems en decisión (9a-bis), no motivos con texto
    fireEvent.click(consulta('RFQ-D'));
    await esperar();
    expect(document.body.textContent).toContain('Precio');
    expect(document.body.textContent).toContain('Residuo');
  });

  it('una solicitud con la bandera en la raíz, un ítem Pedido y otro Denegado aparece, pero su consulta solo trae el ítem rechazado', async () => {
    const G = s('G', 'Pedido Parcial', [l('bomba-ganada', 'Pedido'), l('codo-rechazado', 'Denegado', { motivoRechazo: 'Sin stock' })], { motivoVentaPerdida: { nombre: 'Precio' } });
    montarLista([G]);
    await esperar();
    expect(correlativos()).toEqual(['RFQ-G']);
    const consulta = filasLista()[0].querySelector('button[title="Consultar motivos de anulación"]');
    expect(consulta.textContent).toContain('(1)');
    fireEvent.click(consulta);
    await esperar();
    expect(document.body.textContent).toContain('codo-rechazado');
    expect(document.body.textContent).not.toContain('bomba-ganada');
  });

  it('las pestañas de anuladas no cambian: "Con ítems anulados" sigue consultando los ítems Anulado con su motivo', async () => {
    const H = s('H', 'Pedido Parcial', [l('bomba', 'Pedido'), l('tubo', 'Anulado', { motivoAnulacion: 'Cliente cancela' })]);
    montarLista([H], 'anuladas-parcial');
    await esperar();
    expect(correlativos()).toEqual(['RFQ-H']);
    expect(filasLista()[0].querySelector('button[title="Consultar motivos de anulación"]').textContent).toContain('(1)');
  });

  it('una solicitud con la bandera en la raíz y un ítem Pedido ya no aparece en la pestaña', async () => {
    montarLista([A]);
    await esperar();
    expect(filasLista()).toHaveLength(0);
  });
});

describe('Fila, pestaña y KPI rotativo con los mismos filtros', () => {
  const OTRAS = [
    s('E', 'Denegado', [l('x', 'Denegado'), l('y', 'Rechazado'), l('z', 'Cancelado')], { vendedorNombre: 'Luis Pérez', vendedorId: 'u2', cliente: 'Otro Cliente' }),
    s('F', 'Venta Perdida', [l('w', 'Venta Perdida')], { vendedorNombre: 'Luis Pérez', vendedorId: 'u2', cliente: 'Otro Cliente' })
  ];

  it('sin filtros: los 3 de Ana + 3 rechazos de E + 1 venta perdida de F = 7 ítems; la pestaña lista B, D, E y F', async () => {
    montarDashboard([...DATOS, ...OTRAS]);
    await esperar();
    const items = numeroFila();
    const solicitudes = Number(subtextoFila().match(/en (\d+) solicitud/)[1]);
    cleanup();
    montarLista([...DATOS, ...OTRAS]);
    await esperar();
    expect(filasLista()).toHaveLength(solicitudes);
    expect(correlativos()).toEqual(['RFQ-B', 'RFQ-D', 'RFQ-E', 'RFQ-F']);
    expect(items).toBe(3 + 3 + 1); // E: Denegado, Rechazado y Cancelado son los tres rechazo
  });

  it('con el filtro de vendedor "Ana": la fila y la pestaña coinciden (3 ítems, 2 solicitudes)', async () => {
    guardar('analisis_vendedor_filter', 'Ana');
    montarDashboard([...DATOS, ...OTRAS]);
    await esperar();
    expect(numeroFila()).toBe(3);
    expect(subtextoFila()).toBe('3 ítems en 2 solicitudes');
    cleanup();
    montarLista([...DATOS, ...OTRAS]);
    await esperar();
    expect(correlativos()).toEqual(['RFQ-B', 'RFQ-D']);
  });

  it('con el filtro de cliente "otro": la fila y la pestaña coinciden (E y F)', async () => {
    guardar('analisis_cliente_search', 'otro');
    montarDashboard([...DATOS, ...OTRAS]);
    await esperar();
    const solicitudes = Number(subtextoFila().match(/en (\d+) solicitud/)[1]);
    cleanup();
    montarLista([...DATOS, ...OTRAS]);
    await esperar();
    expect(filasLista()).toHaveLength(solicitudes);
    expect(correlativos()).toEqual(['RFQ-E', 'RFQ-F']);
  });

  it('el KPI rotativo ("Ítems en venta perdida" + "Rechazos") suma lo mismo que la fila', async () => {
    montarDashboard(DATOS);
    await esperar();
    const fila = numeroFila();
    await verVentasPerdidas();
    expect(valorTarjeta('Ítems en venta perdida')).toBe(1);
    expect(valorTarjeta('Rechazos')).toBe(2);
    expect(valorTarjeta('Ítems en venta perdida') + valorTarjeta('Rechazos')).toBe(fila);
  });

  it('la tarjeta "Ítems en venta perdida" dice cuántas solicitudes tienen ítems en venta perdida (solo D)', async () => {
    montarDashboard(DATOS);
    await esperar();
    await verVentasPerdidas();
    expect(tarjeta('Ítems en venta perdida').textContent).toContain('1 solicitud involucrada');
  });

  it('el Directorio de Clientes da las mismas cifras de ventas perdidas y rechazos con los mismos datos', async () => {
    montarDirectorio(DATOS);
    await esperar();
    const fila = filasLista().find((tr) => tr.textContent.includes('Bombas del Sur'));
    const cabeceras = [...document.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    const celda = (nombre) => Number(fila.querySelectorAll('td')[cabeceras.indexOf(nombre)].textContent.trim());
    expect(celda('Ventas perdidas')).toBe(1);
    expect(celda('Rechazos')).toBe(2);
  });
});
