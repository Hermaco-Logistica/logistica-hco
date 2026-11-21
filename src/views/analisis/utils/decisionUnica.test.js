import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({ collection: vi.fn(), getDocs: vi.fn() }));

import { decisionItem, decisionPerdidaItem } from './perdidasPorItem';
import { obtenerEstadoDecision } from './decisionFilter';
import { obtenerTextoConsultaMovimiento, prepararDatosConsultaMovimiento, tieneMotivoConsultaMovimiento } from './consultaMovimiento';

/**
 * Decisión de un ítem con la regla única (F8d, commit 9a): `decisionItem` devuelve los textos de siempre ('Venta Perdida', 'Rechazo', 'Anulado') según
 * `estadoFinalItem`, así que `decisionFilter.js` no cambia. Un ítem sin `estadoItem` hereda el estado de la solicitud.
 */
const MOTIVO = { nombre: 'Precio alto', codigo: 'PRECIO', categoria: 'Precio' };
const li = (estadoItem, extra = {}) => ({ desc: 'bomba', marca: 'X', cant: 1, precio: 10, fob: 10, ...(estadoItem ? { estadoItem } : {}), ...extra });
const mov = (solicitud, item, extra = {}) => ({ solicitudOriginal: solicitud, itemOriginal: item, producto: 'bomba', marca: 'X', cliente: 'Bombas del Sur', correlativo: 'RFQ-1', idxProducto: 0, ...extra });

describe('decisionItem', () => {
  it.each([
    ['ítem Venta Perdida', { estado: 'Cotizado' }, li('Venta Perdida'), 'Venta Perdida'],
    ['ítem con motivoVentaPerdida y otro estado', { estado: 'Cotizado' }, li('Cotizado', { motivoVentaPerdida: MOTIVO }), 'Venta Perdida'],
    ['ítem Cancelado', { estado: 'Cotizado' }, li('Cancelado'), 'Rechazo'],
    ['ítem Rechazado', { estado: 'Cotizado' }, li('Rechazado'), 'Rechazo'],
    ['ítem Denegado', { estado: 'Cotizado' }, li('Denegado'), 'Rechazo'],
    ['ítem con motivoRechazo', { estado: 'Cotizado' }, li('Cotizado', { motivoRechazo: 'No aplica' }), 'Rechazo'],
    ['ítem Anulado', { estado: 'Cotizado' }, li('Anulado'), 'Anulado'],
    ['ítem Cotizado con motivoAnulacion', { estado: 'Cotizado' }, li('Cotizado', { motivoAnulacion: 'Duplicada' }), 'Anulado'],
    ['ítem sin estadoItem en solicitud Venta Perdida', { estado: 'Venta Perdida' }, li(null), 'Venta Perdida'],
    ['ítem sin estadoItem en solicitud Denegada', { estado: 'Denegado' }, li(null), 'Rechazo'],
    ['ítem sin estadoItem en solicitud Anulada', { estado: 'Anulado' }, li(null), 'Anulado']
  ])('%s → %s', (_n, solicitud, item, esperado) => {
    expect(decisionItem(solicitud, item)).toBe(esperado);
  });

  it.each([
    ['bandera de venta perdida en la raíz y un ítem Pedido', { estado: 'Cotizado', motivoVentaPerdida: MOTIVO }, li('Pedido')],
    ['bandera de venta perdida en la raíz y un ítem Cotizado', { estado: 'Cotizado', motivoVentaPerdida: MOTIVO }, li('Cotizado')],
    ['ítem Pedido con motivoVentaPerdida suelto', { estado: 'Pedido' }, li('Pedido', { motivoVentaPerdida: MOTIVO })],
    ['ítem Pedido en una solicitud Anulada', { estado: 'Anulado' }, li('Pedido')],
    ['ítem Pedido con motivoAnulacion suelto', { estado: 'Pedido' }, li('Pedido', { motivoAnulacion: 'Suelto' })],
    ['ítem Pendiente', { estado: 'Pendiente' }, li('Pendiente')]
  ])('%s → no es decisión', (_n, solicitud, item) => {
    expect(decisionItem(solicitud, item)).toBeNull();
  });

  it('la bandera de venta perdida en la raíz no cambia a un ítem Cancelado: sigue siendo rechazo', () => {
    expect(decisionItem({ estado: 'Cotizado', motivoVentaPerdida: MOTIVO }, li('Cancelado'))).toBe('Rechazo');
  });

  it('nunca lanza con solicitud o ítem nulos', () => {
    expect(decisionItem(null, null)).toBeNull();
    expect(decisionItem(undefined, {})).toBeNull();
  });

  it('decisionPerdidaItem sigue sin devolver Anulado', () => {
    expect(decisionPerdidaItem({ estado: 'Cotizado' }, li('Anulado'))).toBeNull();
    expect(decisionPerdidaItem({ estado: 'Cotizado' }, li('Venta Perdida'))).toBe('Venta Perdida');
  });

  it('los textos coinciden con los de decisionFilter, que no cambia', () => {
    expect(obtenerEstadoDecision('ventas-perdidas')).toBe('Venta Perdida');
    expect(obtenerEstadoDecision('rechazos')).toBe('Rechazo');
    expect(obtenerEstadoDecision('anulados')).toBe('Anulado');
  });
});

describe('consulta de motivo del movimiento (modal de Consulta)', () => {
  it('un ítem Venta Perdida con motivo muestra su motivo, no "Sin motivo registrado"', () => {
    const m = mov({ estado: 'Cotizado' }, li('Venta Perdida', { motivoVentaPerdida: MOTIVO }));
    const datos = prepararDatosConsultaMovimiento(m);
    expect(datos.tipo).toBe('ventaPerdida');
    expect(datos.data.items[0].motivoVentaPerdida).toEqual(MOTIVO);
    expect(datos.data.items[0].motivoNombre).toBeUndefined();
    expect(obtenerTextoConsultaMovimiento(m)).toBe('Consultar motivo de venta perdida');
  });

  it('un ítem que es venta perdida por la regla nueva pero no trae motivo muestra "Sin motivo registrado"', () => {
    const m = mov({ estado: 'Venta Perdida' }, li(null));
    expect(tieneMotivoConsultaMovimiento(m)).toBe(true);
    const datos = prepararDatosConsultaMovimiento(m);
    expect(datos.tipo).toBe('ventaPerdida');
    expect(datos.data.items[0].motivoNombre).toBe('Sin motivo registrado');
    expect(datos.data.items[0].tipoDecision).toBe('venta_perdida');
  });

  it('un ítem Venta Perdida sin motivo en el ítem usa el motivo de la solicitud si lo trae (no cae a "Sin motivo registrado")', () => {
    const m = mov({ estado: 'Venta Perdida', motivoVentaPerdida: MOTIVO }, li('Venta Perdida'));
    const datos = prepararDatosConsultaMovimiento(m);
    expect(datos.data.items[0].motivoNombre).toBeUndefined();
    expect(datos.data.motivoVentaPerdida).toEqual(MOTIVO);
  });

  it('un ítem Cancelado con la bandera de venta perdida en la raíz se consulta como rechazo, no como venta perdida', () => {
    const m = mov({ estado: 'Cotizado', motivoVentaPerdida: MOTIVO }, li('Cancelado', { motivoRechazo: 'No aplica' }));
    expect(obtenerTextoConsultaMovimiento(m)).toBe('Consultar motivo de rechazo');
    expect(prepararDatosConsultaMovimiento(m).tipo).toBe('decision');
  });

  it('un ítem Pedido con la bandera de venta perdida en la raíz no tiene botón de consulta', () => {
    expect(tieneMotivoConsultaMovimiento(mov({ estado: 'Cotizado', motivoVentaPerdida: MOTIVO }, li('Pedido')))).toBe(false);
  });

  it('un ítem Pedido con motivoVentaPerdida suelto (movimiento con el motivo copiado) no tiene botón de consulta', () => {
    const item = li('Pedido', { motivoVentaPerdida: MOTIVO });
    expect(tieneMotivoConsultaMovimiento(mov({ estado: 'Pedido' }, item, { motivoVentaPerdida: MOTIVO }))).toBe(false);
  });

  it('un ítem Anulado, uno Cancelado y uno de una solicitud Anulada tienen botón y el texto de anulación o rechazo', () => {
    expect(tieneMotivoConsultaMovimiento(mov({ estado: 'Cotizado' }, li('Anulado')))).toBe(true);
    expect(obtenerTextoConsultaMovimiento(mov({ estado: 'Cotizado' }, li('Anulado')))).toBe('Consultar motivo de anulación');
    expect(obtenerTextoConsultaMovimiento(mov({ estado: 'Cotizado' }, li('Cancelado')))).toBe('Consultar motivo de rechazo');
    const heredado = mov({ estado: 'Anulado' }, li('Pedido'), { estadoItem: 'Pedido' });
    expect(obtenerTextoConsultaMovimiento(heredado)).toBe('Consultar motivo de anulación'); // fallback "solicitud Anulada"
    expect(prepararDatosConsultaMovimiento(heredado).tipo).toBe('decision');
    expect(tieneMotivoConsultaMovimiento(heredado)).toBe(true); // sin la solicitud Anulada no habría ninguna decisión y el botón faltaría
    expect(tieneMotivoConsultaMovimiento(mov({ estado: 'Cotizado' }, li('Pedido')))).toBe(false);
  });

  it('un movimiento sin ítem ni solicitud no lanza', () => {
    expect(tieneMotivoConsultaMovimiento(null)).toBe(false);
    expect(prepararDatosConsultaMovimiento(null)).toBeNull();
    expect(tieneMotivoConsultaMovimiento({})).toBe(false);
  });
});
