import { describe, expect, it } from 'vitest';
import { camposConversionEntidad, claveCliente, claveVendedor, nombreCliente, nombreVendedor, resumirEntidades } from './resumenEntidades';
import { resumirLineas } from './resumenProductos';
import { resumirGanadas } from '../../../utils/resultadoSolicitud';
import { CLIENTE_K, PED_0020, PED_0030 } from '../../../utils/casosMetricas.fixtures';

/**
 * `resumirEntidades` (F8d, commit 2): el cálculo de `resumirLineas` con el cliente (o el vendedor) como clave, más las solicitudes ganadas y parciales de
 * cada entidad con `resumirGanadas`. Las pruebas fijan las cifras por tabla, la regla de pedido confirmado, la solicitud sin ítems, la normalización del
 * nombre y que las entidades sumen lo mismo que el conjunto entero.
 */
const item = (estadoItem, extra = {}) => ({ desc: 'bomba', marca: 'X', cant: 1, fob: 10, precio: 10, estadoItem, ...extra });
const sol = (id, cliente, productos, extra = {}) => ({ id, correlativo: `RFQ-${id}`, cliente, estado: 'Cotizado', tipo: 'RFQ', vendedorNombre: 'Ana', productos, ...extra });

const SOLICITUDES = [
  // Éxito, con dos grafías del mismo nombre: una sola entidad.
  sol('1', 'Ferretería Éxito', [item('Pedido'), item('Pedido')]), // Ganada (2 ganados)
  sol('2', ' FERRETERIA EXITO ', [item('Pedido'), item('Venta Perdida'), item('Rechazado'), item('Anulado')]), // Ganada parcial (1 ganado, 1 VP, 1 rechazo, 1 anulado)
  // Beta: abiertos, un pedido aprobado sin notificar (PED-0020: no es Ganado) y una solicitud sin ítems.
  sol('3', 'Beta', [item('Cotizado'), item('Pendiente', { fob: 0, precio: 0 })]),
  { ...PED_0020, cliente: 'Beta' },
  sol('5', 'Beta', []),
  // Gamma: solo una venta perdida (cerrado, sin ganados: conversión 0).
  sol('6', 'Gamma', [item('Venta Perdida')]),
  // Delta: solo abiertos (sin cerrados: conversión null).
  sol('7', 'Delta', [item('Cotizado')])
];

const CLAVE_EXITO = claveCliente({ cliente: 'Ferretería Éxito' });
const porClave = (entidades) => Object.fromEntries(entidades.map((e) => [e.clave, e]));

describe('claveCliente y nombreCliente', () => {
  it('normalizan como el Directorio y el Historial de Cliente: minúsculas, sin tildes ni signos, sin espacios sobrantes', () => {
    expect(claveCliente({ cliente: 'Ferretería Éxito' })).toBe(claveCliente({ cliente: ' FERRETERIA EXITO ' }));
    expect(claveCliente({ cliente: 'Cliente Uno, S.A.' })).toBe(claveCliente({ cliente: 'CLIENTE UNO SA' }));
    expect(claveCliente({ cliente: 'Beta' })).not.toBe(claveCliente({ cliente: 'Gamma' }));
  });

  it('un cliente que falta o está en blanco es "Consumidor Final", con una sola clave', () => {
    const clave = claveCliente({ cliente: 'Consumidor Final' });
    expect(claveCliente({})).toBe(clave);
    expect(claveCliente({ cliente: '   ' })).toBe(clave);
    expect(claveCliente(null)).toBe(clave);
    expect(nombreCliente({})).toBe('Consumidor Final');
    expect(nombreCliente({ cliente: '   ' })).toBe('Consumidor Final');
    expect(nombreCliente({ cliente: '  Beta ' })).toBe('Beta');
  });
});

describe('claveVendedor y nombreVendedor', () => {
  it('normalizan como el Historial de Vendedor: minúsculas, sin tildes, signos ni espacios, así que las variantes de un nombre son una sola clave', () => {
    expect(claveVendedor({ vendedorNombre: 'Ana Martínez' })).toBe(claveVendedor({ vendedorNombre: 'ana martinez' }));
    expect(claveVendedor({ vendedorNombre: 'Ana Martínez' })).toBe(claveVendedor({ vendedorNombre: '  ANA  MARTÍNEZ. ' }));
    expect(claveVendedor({ vendedorNombre: 'Ana' })).not.toBe(claveVendedor({ vendedorNombre: 'Luis' }));
  });

  it('ni el correo ni el id agrupan: el mismo nombre con otro correo u otro id sigue siendo el mismo vendedor, y otro nombre con el mismo correo no', () => {
    expect(claveVendedor({ vendedorNombre: 'Ana', vendedorEmail: 'a@x.net', vendedorId: 'u1' })).toBe(claveVendedor({ vendedorNombre: 'Ana', vendedorEmail: 'b@x.net', vendedorId: 'u2' }));
    expect(claveVendedor({ vendedorNombre: 'Ana', vendedorEmail: 'a@x.net' })).not.toBe(claveVendedor({ vendedorNombre: 'Luis', vendedorEmail: 'a@x.net' }));
  });

  it('un vendedor que falta, está en blanco o solo trae signos es "Sin asignar", con una sola clave', () => {
    const clave = claveVendedor({ vendedorNombre: 'Sin asignar' });
    expect(claveVendedor({})).toBe(clave);
    expect(claveVendedor({ vendedorNombre: '   ' })).toBe(clave);
    expect(claveVendedor({ vendedorNombre: '---' })).toBe(clave);
    expect(claveVendedor(null)).toBe(clave);
    expect(nombreVendedor({})).toBe('Sin asignar');
    expect(nombreVendedor({ vendedorNombre: '   ' })).toBe('Sin asignar');
    expect(nombreVendedor({ vendedorNombre: '  Ana ' })).toBe('Ana');
    expect(nombreVendedor(undefined)).toBe('Sin asignar');
  });

  it('resumirEntidades con claveVendedor une las variantes de un vendedor y deja aparte a los demás', () => {
    const r = porClave(resumirEntidades([
      sol('1', 'A', [item('Pedido')], { vendedorNombre: 'Ana Martínez' }),
      sol('2', 'B', [item('Venta Perdida')], { vendedorNombre: 'ana martinez' }),
      sol('3', 'C', [item('Cotizado')], { vendedorNombre: 'Luis' }),
      sol('4', 'D', [item('Cotizado')], { vendedorNombre: undefined })
    ], claveVendedor, { nombreDe: nombreVendedor }));
    expect(Object.keys(r)).toHaveLength(3);
    expect(r[claveVendedor({ vendedorNombre: 'Ana Martínez' })]).toMatchObject({ totalSolicitudes: 2, ganadas: 1, cerrados: 2, conversion: 50, solicitudesGanadas: 1, nombre: 'Ana Martínez' });
    expect(r[claveVendedor({})].nombre).toBe('Sin asignar');
  });
});

describe('camposConversionEntidad', () => {
  it('copia los campos de conversión de un resumen y deja en ceros, con conversión null ("—"), a una entidad sin resumen', () => {
    const [e] = resumirEntidades([sol('1', 'A', [item('Pedido'), item('Venta Perdida'), item('Cotizado')])], claveCliente);
    expect(camposConversionEntidad(e)).toEqual({ ganadas: 1, cerrados: 2, abiertos: 1, conversion: 50, solicitudesGanadas: 0, solicitudesParciales: 1 });
    expect(camposConversionEntidad(undefined)).toEqual({ ganadas: 0, cerrados: 0, abiertos: 0, conversion: null, solicitudesGanadas: 0, solicitudesParciales: 0 });
  });
});

describe('resumirEntidades: cifras por entidad', () => {
  const entidades = porClave(resumirEntidades(SOLICITUDES, claveCliente, { nombreDe: nombreCliente }));

  it('una entidad por cliente normalizado: las dos grafías de "Ferretería Éxito" son una sola', () => {
    expect(Object.keys(entidades).sort()).toEqual([CLAVE_EXITO, 'beta', 'delta', 'gamma'].sort());
  });

  it.each([
    ['Ferretería Éxito', { totalSolicitudes: 2, ganadas: 3, ventasPerdidas: 1, rechazos: 1, anulaciones: 1, abiertos: 0, cerrados: 6, conversion: 50, solicitudesGanadas: 1, solicitudesParciales: 1 }],
    ['Beta', { totalSolicitudes: 2, ganadas: 0, ventasPerdidas: 0, rechazos: 0, anulaciones: 0, abiertos: 4, cerrados: 0, conversion: null, solicitudesGanadas: 0, solicitudesParciales: 0 }],
    ['Gamma', { totalSolicitudes: 1, ganadas: 0, ventasPerdidas: 1, rechazos: 0, anulaciones: 0, abiertos: 0, cerrados: 1, conversion: 0, solicitudesGanadas: 0, solicitudesParciales: 0 }],
    ['Delta', { totalSolicitudes: 1, ganadas: 0, ventasPerdidas: 0, rechazos: 0, anulaciones: 0, abiertos: 1, cerrados: 0, conversion: null, solicitudesGanadas: 0, solicitudesParciales: 0 }]
  ])('%s', (cliente, esperado) => {
    expect(entidades[claveCliente({ cliente })]).toMatchObject(esperado);
  });

  it('los ítems por estado final salen de `items`', () => {
    expect(entidades[CLAVE_EXITO].items).toEqual({ ganado: 3, ventaPerdida: 1, rechazo: 1, anulado: 1, abierto: 0 });
  });

  it('el nombre es el más largo de los que tiene la entidad (sin espacios sobrantes), o la clave si no se da `nombreDe`', () => {
    expect(entidades[CLAVE_EXITO].nombre).toBe('Ferretería Éxito');
    expect(porClave(resumirEntidades(SOLICITUDES, claveCliente)).gamma.nombre).toBe('gamma');
  });

  it('con grafías de distinto largo el nombre es el más largo, en cualquier orden, y no cuenta el de una solicitud sin ítems', () => {
    const corta = sol('a', 'FERRETERIA EXITO SA', [item('Pedido')]);
    const larga = sol('b', 'Ferretería Éxito, S.A. de C.V.', [item('Pedido')]);
    const vacia = sol('c', 'FERRETERIA EXITO SA DE CV Sucursal Centro Histórico', []);
    expect(resumirEntidades([corta, larga], () => 'x', { nombreDe: nombreCliente })[0].nombre).toBe('Ferretería Éxito, S.A. de C.V.');
    expect(resumirEntidades([larga, corta], () => 'x', { nombreDe: nombreCliente })[0].nombre).toBe('Ferretería Éxito, S.A. de C.V.');
    expect(resumirEntidades([corta, vacia, larga], () => 'x', { nombreDe: nombreCliente })[0].nombre).toBe('Ferretería Éxito, S.A. de C.V.');
  });

  it('el resultado lleva `clave` y no `desc`, y los conjuntos de trabajo ya no están', () => {
    const e = entidades.gamma;
    expect(e.clave).toBe('gamma');
    expect(e).not.toHaveProperty('desc');
    expect(e).not.toHaveProperty('_solicitudes');
    expect(e).not.toHaveProperty('_clientes');
  });
});

describe('resumirEntidades: pedido aprobado sin notificar', () => {
  it('no cuenta como Ganado: son dos ítems abiertos y la solicitud no es Ganada', () => {
    const [e] = resumirEntidades([{ ...PED_0020, cliente: 'Beta' }], claveCliente);
    expect(e).toMatchObject({ ganadas: 0, abiertos: 2, cerrados: 0, conversion: null, solicitudesGanadas: 0, solicitudesParciales: 0 });
  });

  it('con `pedidoGenerado` verdadero el mismo ítem sí es Ganado', () => {
    const generado = { ...PED_0020, cliente: 'Beta', productos: PED_0020.productos.map((p) => ({ ...p, pedidoGenerado: true })) };
    const [e] = resumirEntidades([generado], claveCliente);
    expect(e).toMatchObject({ ganadas: 2, abiertos: 0, cerrados: 2, conversion: 100, solicitudesGanadas: 1 });
  });
});

describe('resumirEntidades: solicitudes que no cuentan', () => {
  it('una solicitud sin ítems (lista vacía, sin lista o nula) no cuenta ni crea una entidad', () => {
    const r = resumirEntidades([sol('a', 'Vacía', []), { id: 'b', cliente: 'Sin lista' }, null, undefined, sol('c', 'Con ítems', [item('Pedido')])], claveCliente);
    expect(r.map((e) => e.clave)).toEqual([claveCliente({ cliente: 'Con ítems' })]);
    expect(r[0].totalSolicitudes).toBe(1);
  });

  it('una solicitud sin ítems de una entidad que sí tiene otras no suma a sus solicitudes', () => {
    expect(porClave(resumirEntidades(SOLICITUDES, claveCliente)).beta.totalSolicitudes).toBe(2); // la solicitud 5 de Beta no tiene ítems
  });

  it('una clave vacía descarta la solicitud', () => {
    const r = resumirEntidades([sol('a', 'Beta', [item('Pedido')]), sol('b', 'Gamma', [item('Pedido')])], (s) => (s.cliente === 'Gamma' ? '' : s.cliente));
    expect(r.map((e) => e.clave)).toEqual(['Beta']);
  });

  it('una lista que no es un arreglo, o vacía, da un arreglo vacío', () => {
    expect(resumirEntidades(undefined, claveCliente)).toEqual([]);
    expect(resumirEntidades([], claveCliente)).toEqual([]);
  });
});

describe('resumirEntidades: la suma de las entidades es el conjunto entero', () => {
  it.each([
    ['las solicitudes de la tabla', SOLICITUDES],
    ['PED-0030 y PED-0020 con la tabla', [PED_0030, PED_0020, ...SOLICITUDES]],
    ['el Cliente K reconstruido más la tabla', [...CLIENTE_K, ...SOLICITUDES]]
  ])('ítems, ganados, cerrados, abiertos y solicitudes ganadas de %s', (_nombre, solicitudes) => {
    const entidades = resumirEntidades(solicitudes, claveCliente);
    const conItems = solicitudes.filter((s) => Array.isArray(s?.productos) && s.productos.length > 0);
    const lineas = conItems.flatMap((solicitud, indiceSolicitud) => solicitud.productos.map((it, indiceItem) => ({ solicitud, item: it, indiceSolicitud, indiceItem })));
    const [todo] = resumirLineas(lineas, { clave: () => 'todo' });
    const { ganadas, parciales } = resumirGanadas(conItems);
    const suma = (campo) => entidades.reduce((total, e) => total + e[campo], 0);
    expect(suma('ganadas')).toBe(todo.ganadas);
    expect(suma('cerrados')).toBe(todo.cerrados);
    expect(suma('abiertos')).toBe(todo.abiertos);
    expect(suma('ventasPerdidas')).toBe(todo.ventasPerdidas);
    expect(suma('rechazos')).toBe(todo.rechazos);
    expect(suma('anulaciones')).toBe(todo.anulaciones);
    expect(suma('totalSolicitudes')).toBe(conItems.length);
    expect(suma('solicitudesGanadas')).toBe(ganadas);
    expect(suma('solicitudesParciales')).toBe(parciales);
    // Cada ítem está en exactamente un estado final: ganados + cerrados que no son ganados + abiertos = todas las líneas.
    expect(suma('cerrados') + suma('abiertos')).toBe(lineas.length);
  });

  it('con una sola entidad es el resumen del Cliente K de la auditoría (29 ganados de 66 cerrados, "16 (+2 parc.)")', () => {
    const [k] = resumirEntidades(CLIENTE_K, claveCliente);
    expect(k).toMatchObject({ ganadas: 29, ventasPerdidas: 15, rechazos: 2, anulaciones: 20, abiertos: 3, cerrados: 66, totalSolicitudes: 39, solicitudesGanadas: 16, solicitudesParciales: 2 });
    expect(k.conversion).toBeCloseTo(43.9, 1);
  });
});

describe('resumirEntidades: la clave puede ser otra (vendedor)', () => {
  it('agrupa por la función que se le dé', () => {
    const solicitudes = [
      sol('1', 'A', [item('Pedido')], { vendedorNombre: 'Ana' }),
      sol('2', 'B', [item('Venta Perdida')], { vendedorNombre: 'Ana' }),
      sol('3', 'A', [item('Pedido')], { vendedorNombre: 'Luis' })
    ];
    const r = porClave(resumirEntidades(solicitudes, (s) => s.vendedorNombre));
    expect(r.Ana).toMatchObject({ totalSolicitudes: 2, ganadas: 1, cerrados: 2, conversion: 50, solicitudesGanadas: 1 });
    expect(r.Luis).toMatchObject({ totalSolicitudes: 1, ganadas: 1, cerrados: 1, conversion: 100, solicitudesGanadas: 1 });
  });
});
