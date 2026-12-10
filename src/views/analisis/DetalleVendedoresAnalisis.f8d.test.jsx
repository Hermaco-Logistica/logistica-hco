// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../../firebase', () => ({ auth: { currentUser: { uid: 'u1', email: 'yo@hermaco.net' } }, db: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), updateDoc: vi.fn(), collection: vi.fn(), query: vi.fn(), where: vi.fn(), onSnapshot: vi.fn(() => () => {}) }));
vi.mock('../../utils/exportarExcel', () => ({ exportarMovimientosExcel: vi.fn(), exportarTodosLosMovimientosExcel: vi.fn(), extraerTodosLosMovimientos: vi.fn(() => []) }));

import { DetalleVendedoresAnalisis as Directorio } from './DetalleVendedoresAnalisis';
import { DetalleVendedorHistorial } from './DetalleVendedorHistorial';
import { reiniciarCapasParaPruebas } from '../../components/filtros/capasAtras';
import { reiniciarPopoverUnico } from '../../utils/popoverUnico';
import { PED_0020 } from '../../utils/casosMetricas.fixtures';

/**
 * Directorio de Vendedores (F8d, commit 4): conversión por ítems (ganados ÷ cerrados), "Ganadas" con las solicitudes ganadas y parciales, anulaciones,
 * ventas perdidas y rechazos con la regla única (`estadoFinalItem`), "Monto en Pedidos" solo con ítems Ganado, la agrupación por nombre normalizado
 * (la misma comparación del Historial de Vendedor) y la misma cifra que el Historial con los mismos filtros.
 *
 * Datos del vendedor "Ana" (los mismos del Directorio de Clientes, precio 10 por unidad):
 *  RFQ-1 Pedido: BOMBA 5 u. y TUBO 3 u. ganados · RFQ-2 venta perdida · RFQ-3 rechazo (Cancelado) · RFQ-4 anulado · RFQ-5 cotizado
 *  RFQ-6 pendiente · RFQ-7 Pedido Parcial: BOMBA 2 u. ganado y TUBO venta perdida · RFQ-8 Pedido con un BOMBA Cotizado (no cuenta como ganado)
 * Ganados 3, cerrados 7 (3 ganados, 2 ventas perdidas, 1 rechazo y 1 anulado), abiertos 3: 42,9 %; 1 solicitud ganada y 1 parcial.
 */
const dia = (n) => new Date(Date.now() - n * 86400000);
const l = (desc, estadoItem, extra = {}) => ({ desc, marca: 'X', cant: 1, estadoItem, precio: 10, fob: 10, ...extra });
const s = (id, estado, productos, extra = {}) => ({
  id, correlativo: `RFQ-${id}`, cliente: 'Bombas del Sur', estado, vendedorNombre: 'Ana', vendedorId: 'u1', vendedorEmail: 'ana@hermaco.net', tipo: 'RFQ',
  fechaS: dia(1), fechaCreacion: dia(1), modalidad: 'Aéreo', productos, ...extra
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

const mm = (matches) => { window.matchMedia = () => ({ matches, addEventListener() {}, removeEventListener() {} }); };
const matchMediaOriginal = window.matchMedia;
const esperar = (ms = 80) => new Promise((r) => setTimeout(r, ms));
const guardar = (clave, valor) => sessionStorage.setItem(clave, JSON.stringify(valor));
const montarDirectorio = (solicitudes) => {
  mm(false);
  return render(<MemoryRouter><Directorio role="comprador" solicitudes={solicitudes} ordenesCompra={[]} /></MemoryRouter>);
};
const montarHistorial = (solicitudes, vendedor) => {
  mm(false);
  return render(
    <MemoryRouter initialEntries={[`/analisis/vendedor/${encodeURIComponent(vendedor)}`]}>
      <Routes><Route path="/analisis/vendedor/:vendedorId" element={<DetalleVendedorHistorial role="comprador" solicitudes={solicitudes} ordenesCompra={[]} />} /></Routes>
    </MemoryRouter>
  );
};
const columna = (nombre) => [...document.querySelectorAll('thead th')].findIndex((th) => th.textContent.trim() === nombre);
const filas = () => [...document.querySelectorAll('table tbody tr')];
const celda = (fila, nombre) => fila.querySelectorAll('td')[columna(nombre)];
const texto = (td) => td.textContent.replace(/\s+/g, ' ').trim();
const filaDe = (vendedor) => filas().find((tr) => tr.querySelector('button[title^="Ver historial de "]')?.getAttribute('title') === `Ver historial de ${vendedor}`);
const nombresFilas = () => filas().map((tr) => tr.querySelector('button[title^="Ver historial de "]').getAttribute('title').replace('Ver historial de ', ''));
const tituloConversionHistorial = () => screen.getByText('Conversión').closest('.surface').querySelector('[title]').getAttribute('title');
const tarjetasMoviles = () => [...document.querySelector('div.md\\:hidden.space-y-3').children];

beforeEach(() => {
  sessionStorage.clear();
  globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
});
afterEach(() => { cleanup(); reiniciarCapasParaPruebas(); reiniciarPopoverUnico(); sessionStorage.clear(); window.matchMedia = matchMediaOriginal; });

describe('Directorio de Vendedores: cifras por ítem y paridad con el Historial de Vendedor', () => {
  it('Ana: conversión 43 % (3 de 7 ítems cerrados), 1 ganada + 1 parcial, y la regla única de ventas perdidas, rechazos y anulaciones', async () => {
    montarDirectorio(DATOS);
    await esperar();
    const fila = filaDe('Ana');
    expect(texto(celda(fila, 'Total Solicitudes'))).toBe('8');
    expect(texto(celda(fila, 'Ganadas'))).toBe('1+1 parc.');
    expect(texto(celda(fila, 'Conversión'))).toBe('43%');
    expect(texto(celda(fila, 'Anulaciones'))).toBe('1');
    expect(texto(celda(fila, 'Ventas perdidas'))).toBe('2');
    expect(texto(celda(fila, 'Rechazos'))).toBe('1');
    expect(texto(celda(fila, 'Cotizadas'))).toBe('4'); // sigue por el estado guardado de la solicitud (Pedido, Pedido Parcial, Pedido y Cotizado)
  });

  it('el title de la conversión es el mismo texto del Historial de Vendedor (con los ítems abiertos) y no hay texto visible nuevo', async () => {
    montarDirectorio(DATOS);
    await esperar();
    const etiqueta = celda(filaDe('Ana'), 'Conversión').querySelector('[title]');
    const titulo = etiqueta.getAttribute('title');
    expect(titulo).toBe('Conversión 42,9 %: 3 ítems ganados de 7 cerrados (1 solicitud ganada + 1 parcial). 3 ítems abiertos no cuentan');
    expect(etiqueta.textContent).toBe('43%');
    cleanup();
    montarHistorial(DATOS, 'Ana');
    await esperar();
    expect(tituloConversionHistorial()).toBe(titulo);
  });

  it('con el filtro de cliente del dashboard, el Directorio y el Historial dan las mismas cifras', async () => {
    const otro = [s('9', 'Pedido', [l('bomba', 'Pedido', { cant: 6 })], { cliente: 'Otro Cliente' })];
    guardar('analisis_cliente_search', 'bombas');
    montarDirectorio([...DATOS, ...otro]);
    await esperar();
    const fila = filaDe('Ana');
    expect(texto(celda(fila, 'Total Solicitudes'))).toBe('8');
    const titulo = celda(fila, 'Conversión').querySelector('[title]').getAttribute('title');
    expect(titulo).toContain('3 ítems ganados de 7 cerrados (1 solicitud ganada + 1 parcial)');
    cleanup();
    montarHistorial([...DATOS, ...otro], 'Ana');
    await esperar();
    expect(tituloConversionHistorial()).toBe(titulo);
  });

  it('la tarjeta móvil dice lo mismo que la fila: Ganadas "1+1", conversión 43 % con el mismo title y "Monto en Pedidos"', async () => {
    montarDirectorio(DATOS);
    await esperar();
    const tarjeta = tarjetasMoviles().find((t) => t.textContent.includes('Ana'));
    const plano = tarjeta.textContent.replace(/\s+/g, ' ');
    expect(plano).toContain('Ganadas');
    expect(plano).toContain('1+1');
    expect(plano).toContain('Monto en Pedidos');
    expect(plano).toContain('Conversión');
    expect(plano).not.toMatch(/Efectividad|Monto Ganado/);
    expect(plano).not.toMatch(/(^|[^n] )Pedidos\d/); // la caja ya no se llama "Pedidos" (queda "Monto en Pedidos")
    const valor = [...tarjeta.querySelectorAll('[title]')].find((e) => e.getAttribute('title').startsWith('Conversión '));
    expect(valor.textContent).toBe('43%');
    expect(valor.getAttribute('title')).toBe('Conversión 42,9 %: 3 ítems ganados de 7 cerrados (1 solicitud ganada + 1 parcial). 3 ítems abiertos no cuentan');
  });
});

describe('Directorio de Vendedores: agrupación por nombre normalizado (opción B)', () => {
  const VARIANTES = [
    s('1', 'Pedido', [l('a', 'Pedido')], { vendedorNombre: 'Ana Martínez', vendedorId: 'u1', vendedorEmail: '' }),
    s('2', 'Venta Perdida', [l('b', 'Venta Perdida')], { vendedorNombre: 'ana martinez', vendedorId: 'u9', vendedorEmail: 'ana@hermaco.net' }),
    s('3', 'Cotizado', [l('c', 'Cotizado')], { vendedorNombre: ' ANA MARTÍNEZ ', vendedorId: 'u2' }),
    s('4', 'Pedido', [l('d', 'Pedido')], { vendedorNombre: 'Luis Pérez', vendedorId: 'u3', vendedorEmail: 'luis@hermaco.net' })
  ];

  it('"Ana Martínez", "ana martinez" y " ANA MARTÍNEZ " son una sola fila, con el correo del primer registro que lo trae', async () => {
    montarDirectorio(VARIANTES);
    await esperar();
    expect(filas()).toHaveLength(2);
    const fila = filaDe('Ana Martínez');
    expect(fila).toBeTruthy();
    expect(texto(celda(fila, 'Total Solicitudes'))).toBe('3');
    expect(texto(celda(fila, 'Ventas perdidas'))).toBe('1');
    expect(fila.textContent).toContain('ana@hermaco.net');
  });

  it('el Historial de esa fila trae las mismas cifras (1 de 2 ítems cerrados ganado)', async () => {
    montarDirectorio(VARIANTES);
    await esperar();
    const titulo = celda(filaDe('Ana Martínez'), 'Conversión').querySelector('[title]').getAttribute('title');
    expect(titulo).toBe('Conversión 50 %: 1 ítem ganado de 2 cerrados (1 solicitud ganada + 0 parciales). 1 ítem abierto no cuenta');
    cleanup();
    montarHistorial(VARIANTES, 'Ana Martínez');
    await esperar();
    expect(tituloConversionHistorial()).toBe(titulo);
  });

  it('el nombre mostrado es el más largo y el correo no agrupa: dos vendedores con otro nombre y el mismo correo son dos filas', async () => {
    montarDirectorio([
      s('1', 'Cotizado', [l('a', 'Cotizado')], { vendedorNombre: 'Ana M.', vendedorEmail: 'comun@hermaco.net' }),
      s('2', 'Cotizado', [l('b', 'Cotizado')], { vendedorNombre: 'Ana Martínez Rivas', vendedorEmail: 'comun@hermaco.net' }),
      s('3', 'Cotizado', [l('c', 'Cotizado')], { vendedorNombre: 'Ana Martínez', vendedorEmail: 'otro@hermaco.net' }),
      s('4', 'Cotizado', [l('d', 'Cotizado')], { vendedorNombre: 'Ana martinez  ', vendedorEmail: 'otro@hermaco.net' })
    ]);
    await esperar();
    expect(nombresFilas().sort()).toEqual(['Ana M.', 'Ana Martínez', 'Ana Martínez Rivas'].sort());
  });

  it('con varias formas del mismo nombre la fila muestra la más larga, sin importar el orden', async () => {
    const dos = (a, b) => [s('1', 'Cotizado', [l('a', 'Cotizado')], { vendedorNombre: a }), s('2', 'Cotizado', [l('b', 'Cotizado')], { vendedorNombre: b })];
    montarDirectorio(dos('Ana Martínez', 'Ana Martínez.'));
    await esperar();
    expect(nombresFilas()).toEqual(['Ana Martínez.']);
    cleanup();
    montarDirectorio(dos('Ana Martínez.', 'Ana Martínez'));
    await esperar();
    expect(nombresFilas()).toEqual(['Ana Martínez.']);
  });
});

describe('Directorio de Vendedores: "Sin asignar"', () => {
  const SIN = [
    s('1', 'Pedido', [l('a', 'Pedido')], { vendedorNombre: undefined, vendedorId: undefined, vendedorEmail: undefined }),
    s('2', 'Cotizado', [l('b', 'Cotizado')], { vendedorNombre: '', vendedorEmail: '' }),
    s('3', 'Cotizado', [l('c', 'Cotizado')], { vendedorNombre: 'Sin asignar' })
  ];

  it('las solicitudes sin nombre, con nombre vacío o con el texto "Sin asignar" son una sola fila', async () => {
    montarDirectorio(SIN);
    await esperar();
    expect(nombresFilas()).toEqual(['Sin asignar']);
    expect(texto(celda(filas()[0], 'Total Solicitudes'))).toBe('3');
  });

  it('el enlace de esa fila abre el Historial de "Sin asignar" con las mismas cifras', async () => {
    montarDirectorio(SIN);
    await esperar();
    const titulo = celda(filaDe('Sin asignar'), 'Conversión').querySelector('[title]').getAttribute('title');
    cleanup();
    montarHistorial(SIN, 'Sin asignar');
    await esperar();
    expect(tituloConversionHistorial()).toBe(titulo);
  });
});

describe('Directorio de Vendedores: sin ítems cerrados, pedido sin confirmar y monto en pedidos', () => {
  it('un vendedor con solo ítems abiertos muestra "—" (en tono suave), no "0%" ni "null%", y su title lo explica', async () => {
    montarDirectorio([s('1', 'Cotizado', [l('bomba', 'Cotizado')], { vendedorNombre: 'Solo Abiertos' })]);
    await esperar();
    const etiqueta = celda(filaDe('Solo Abiertos'), 'Conversión').querySelector('[title]');
    expect(etiqueta.textContent).toBe('—');
    expect(etiqueta.className).toContain('suave');
    expect(etiqueta.getAttribute('title')).toBe('Sin ítems cerrados: no hay conversión (0 solicitudes ganadas + 0 parciales). 1 ítem abierto no cuenta');
    expect(document.body.textContent).not.toMatch(/null%|NaN/);
  });

  it('la etiqueta de la conversión es neutra (sin semáforo): 100 %, 43 % y 5 % usan el mismo tono', async () => {
    const dato = (vendedor, ganados, perdidos) => s(vendedor, 'Pedido Parcial', [
      ...Array.from({ length: ganados }, (_, i) => l(`g${i}`, 'Pedido')),
      ...Array.from({ length: perdidos }, (_, i) => l(`v${i}`, 'Venta Perdida'))
    ], { vendedorNombre: vendedor });
    montarDirectorio([dato('Todo', 1, 0), dato('Medio', 3, 4), dato('Poco', 1, 19)]);
    await esperar();
    const clases = ['Todo', 'Medio', 'Poco'].map((v) => celda(filaDe(v), 'Conversión').querySelector('[title]').className);
    expect(new Set(clases).size).toBe(1);
    expect(clases[0]).toContain('neutral');
    expect(clases[0]).not.toMatch(/exito|azul|suave/);
  });

  it('un pedido aprobado sin notificar (PED-0020) no es ganado: 0 ganadas, conversión "—", 2 ítems abiertos y "Monto en Pedidos" en cero', async () => {
    montarDirectorio([{ ...PED_0020, vendedorNombre: 'Ana', fechaS: dia(1), fechaCreacion: dia(1) }]);
    await esperar();
    const fila = filaDe('Ana');
    expect(texto(celda(fila, 'Ganadas'))).toBe('0');
    expect(texto(celda(fila, 'Conversión'))).toBe('—');
    expect(celda(fila, 'Conversión').querySelector('[title]').getAttribute('title')).toContain('2 ítems abiertos no cuentan');
    expect(texto(celda(fila, 'Monto en Pedidos'))).toBe('$0.00');
  });

  it('un Pedido guardado con un ítem de venta perdida no suma ese ítem al "Monto en Pedidos", pero sí al "Monto Cotizado"', async () => {
    montarDirectorio([s('1', 'Pedido', [l('a', 'Pedido', { cant: 2 }), l('b', 'Venta Perdida', { cant: 5 })], { vendedorNombre: 'Mixto' })]);
    await esperar();
    const fila = filaDe('Mixto');
    expect(texto(celda(fila, 'Monto en Pedidos'))).toBe('$20.00');
    expect(texto(celda(fila, 'Monto Cotizado'))).toBe('$70.00');
    expect(texto(celda(fila, 'Ventas perdidas'))).toBe('1');
    expect(texto(celda(fila, 'Ganadas'))).toBe('0+1 parc.');
  });

  it('el "Monto en Pedidos" de Ana suma solo los ítems Ganado (8 + 2 unidades a 10) y la tarjeta móvil dice lo mismo', async () => {
    montarDirectorio(DATOS);
    await esperar();
    expect(texto(celda(filaDe('Ana'), 'Monto en Pedidos'))).toBe('$100.00');
    const tarjeta = tarjetasMoviles().find((t) => t.textContent.includes('Ana'));
    expect(tarjeta.textContent.replace(/\s+/g, ' ')).toContain('Monto en Pedidos$100.00');
  });

  it('un vendedor cuyas solicitudes no traen ítems sigue en la lista, con sus solicitudes y la conversión "—"', async () => {
    montarDirectorio([s('1', 'Pendiente', [], { vendedorNombre: 'Sin Ítems' }), s('2', 'Cotizado', [l('bomba', 'Cotizado')], { vendedorNombre: 'Con Ítems' })]);
    await esperar();
    expect(nombresFilas().sort()).toEqual(['Con Ítems', 'Sin Ítems']);
    expect(texto(celda(filaDe('Sin Ítems'), 'Total Solicitudes'))).toBe('1');
    expect(texto(celda(filaDe('Sin Ítems'), 'Conversión'))).toBe('—');
  });
});

describe('Directorio de Vendedores: encabezados y orden', () => {
  const solo = (vendedor, ganadas, otras) => [
    ...Array.from({ length: ganadas }, (_, i) => s(`${vendedor}-g${i}`, 'Pedido', [l('a', 'Pedido')], { vendedorNombre: vendedor })),
    ...Array.from({ length: otras }, (_, i) => s(`${vendedor}-o${i}`, 'Cotizado', [l('a', 'Cotizado')], { vendedorNombre: vendedor }))
  ];

  it('los encabezados nuevos son "Ganadas" y "Conversión" con su title, y ya no hay "Ganadas (Pedidos)" ni "Efectividad"', async () => {
    montarDirectorio(DATOS);
    await esperar();
    const th = (nombre) => [...document.querySelectorAll('thead th')].find((x) => x.textContent.trim() === nombre);
    expect(screen.queryByText('Ganadas (Pedidos)')).toBeNull();
    expect(screen.queryAllByText('Efectividad')).toHaveLength(0);
    expect(th('Ganadas').getAttribute('title')).toContain('todos sus ítems ganados');
    expect(th('Conversión').getAttribute('title')).toContain('Ítems ganados ÷ ítems cerrados');
  });

  it('el orden "Más ganadas" usa las solicitudes ganadas y desempata por el total de solicitudes (valor de sesión pedidos)', async () => {
    guardar('analisis_vend_dir_orden', 'pedidos');
    montarDirectorio([...solo('Pocas', 1, 0), ...solo('Muchas', 3, 0), ...solo('Empate Grande', 1, 5), ...solo('Ninguna', 0, 9)]);
    await esperar();
    expect(nombresFilas()).toEqual(['Muchas', 'Empate Grande', 'Pocas', 'Ninguna']);
    expect(screen.getAllByText('Más ganadas').length).toBeGreaterThan(0);
    expect(screen.queryByText('Más Pedidos')).toBeNull();
  });

  it('el orden "Conversión" va de la mayor a la menor por ítems y deja al final a los vendedores sin ítems cerrados (valor de sesión efectividad)', async () => {
    const mixto = (vendedor, ganados, perdidos) => s(vendedor, 'Pedido Parcial', [
      ...Array.from({ length: ganados }, (_, i) => l(`g${i}`, 'Pedido')),
      ...Array.from({ length: perdidos }, (_, i) => l(`v${i}`, 'Venta Perdida'))
    ], { vendedorNombre: vendedor });
    guardar('analisis_vend_dir_orden', 'efectividad');
    // "Cero" tiene conversión 0 % (cerrados sin ganar): va antes que los "—", que no tienen conversión. "Empate" y "Media" dan 50 %: gana la de más solicitudes.
    montarDirectorio([
      ...solo('Abiertos A', 0, 2), mixto('Baja', 1, 3), mixto('Alta', 3, 1), ...solo('Abiertos B', 0, 9), mixto('Media', 2, 2),
      mixto('Cero', 0, 2), mixto('Empate', 1, 1), { ...mixto('Empate', 1, 1), id: 'otra' }
    ]);
    await esperar();
    expect(nombresFilas()).toEqual(['Alta', 'Empate', 'Media', 'Baja', 'Cero', 'Abiertos B', 'Abiertos A']);
    expect(screen.getAllByText('Conversión').length).toBeGreaterThan(0);
    expect(screen.queryByText('Efectividad')).toBeNull();
  });

  it('"Mayor Monto" ordena por el Monto Cotizado de siempre', async () => {
    guardar('analisis_vend_dir_orden', 'monto');
    montarDirectorio([s('x', 'Cotizado', [l('a', 'Cotizado', { cant: 100 })], { vendedorNombre: 'Grande' }), s('y', 'Cotizado', [l('a', 'Cotizado')], { vendedorNombre: 'Chico' }), ...DATOS]);
    await esperar();
    expect(nombresFilas()).toEqual(['Grande', 'Ana', 'Chico']);
  });

  it('"Más ventas perdidas" suma anulaciones, ventas perdidas y rechazos por ítem, aunque la solicitud siga como Pedido', async () => {
    const x = (vendedor, anulados) => s(vendedor, 'Pedido', [l('a', 'Pedido'), ...Array.from({ length: anulados }, (_, i) => l(`n${i}`, 'Anulado'))], { vendedorNombre: vendedor });
    guardar('analisis_vend_dir_orden', 'decisiones');
    montarDirectorio([x('Una', 1), x('Tres', 3), x('Dos', 2)]);
    await esperar();
    expect(nombresFilas()).toEqual(['Tres', 'Dos', 'Una']);
  });
});
