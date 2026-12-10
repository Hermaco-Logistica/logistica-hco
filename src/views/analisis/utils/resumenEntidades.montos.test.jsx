// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { describirConversionEntidad, montosDeSolicitud, textoItemsAbiertos } from './resumenEntidades';
import { TarjetaConversion } from '../components/TarjetaConversion';
import { PED_0020 } from '../../../utils/casosMetricas.fixtures';

/**
 * Montos de los Directorios (F8d, commit 3): "Monto en Pedidos" suma solo los ítems con estado final Ganado y el volumen estimado conserva la fórmula de
 * precio de siempre. Y los textos de conversión que comparte con la tarjeta de los Historiales.
 */
afterEach(cleanup);
const l = (estadoItem, extra = {}) => ({ desc: 'x', cant: 1, precio: 10, estadoItem, ...extra });

describe('montosDeSolicitud: Monto en Pedidos solo con ítems Ganado', () => {
  it('un Pedido guardado con un ítem de venta perdida, otro rechazado y otro cancelado: suma solo el ganado', () => {
    const m = montosDeSolicitud({ estado: 'Pedido', productos: [l('Pedido', { cant: 2 }), l('Venta Perdida', { cant: 3 }), l('Rechazado'), l('Cancelado'), l('Anulado')] });
    expect(m.pedidos).toBe(20);
    expect(m.total).toBe(80);
  });

  it('un ítem sin estado lo decide la solicitud, como antes: en un Pedido guardado suma; en una solicitud Cotizada, no', () => {
    expect(montosDeSolicitud({ estado: 'Pedido', productos: [l(undefined, { cant: 4 })] }).pedidos).toBe(40);
    expect(montosDeSolicitud({ estado: 'Cotizado', productos: [l(undefined, { cant: 4 })] }).pedidos).toBe(0);
  });

  it('el pedido aprobado sin notificar (PED-0020) no suma en pedidos y sí en el volumen', () => {
    const m = montosDeSolicitud(PED_0020);
    expect(m.pedidos).toBe(0);
    expect(m.total).toBeCloseTo(75.08, 2);
  });

  it('el mismo ítem con `pedidoGenerado: true` (ya notificado) sí suma en pedidos', () => {
    const notificado = { ...PED_0020.productos[0], pedidoGenerado: true };
    expect(montosDeSolicitud({ ...PED_0020, productos: [notificado] }).pedidos).toBeCloseTo(34.16, 2);
  });

  it('un ítem Comprado cuenta como ganado', () => {
    expect(montosDeSolicitud({ estado: 'Pedido', productos: [l('Comprado', { cant: 3 })] }).pedidos).toBe(30);
  });

  it('la fórmula de precio no cambia: precioUnitario, precio, subtotal ÷ cantidad y fob, en ese orden', () => {
    const total = (p) => montosDeSolicitud({ estado: 'Pedido', productos: [{ desc: 'x', cant: 2, estadoItem: 'Pedido', ...p }] }).total;
    expect(total({ precioUnitario: 7, precio: 9, fob: 3 })).toBe(14);
    expect(total({ precio: 9, fob: 3 })).toBe(18);
    expect(total({ subtotal: 50, fob: 3 })).toBe(50);
    expect(total({ fob: 3 })).toBe(6);
    expect(total({})).toBe(0);
  });

  it('sin lista de ítems devuelve ceros', () => {
    expect(montosDeSolicitud({})).toEqual({ total: 0, pedidos: 0 });
    expect(montosDeSolicitud(null)).toEqual({ total: 0, pedidos: 0 });
  });
});

describe('textos de la conversión: iguales a los de la tarjeta del Historial', () => {
  it.each([[1], [2], [3], [1200]])('"N ítems abiertos no cuentan" con %i abiertos coincide con el de TarjetaConversion', (abiertos) => {
    const { container } = render(<TarjetaConversion conversion={50} itemsGanados={3} itemsCerrados={6} itemsAbiertos={abiertos} titulo="T" />);
    expect(container.querySelector('[title]').getAttribute('title')).toBe(`T. ${textoItemsAbiertos(abiertos)}`);
  });

  it('sin abiertos no hay texto', () => {
    expect(textoItemsAbiertos(0)).toBe('');
  });

  it('describirConversionEntidad añade las solicitudes ganadas y parciales (singular y plural) y los abiertos', () => {
    const base = { ganadas: 1, cerrados: 4, conversion: 25, abiertos: 0 };
    expect(describirConversionEntidad({ ...base, solicitudesGanadas: 1, solicitudesParciales: 1 })).toBe('Conversión 25 %: 1 ítem ganado de 4 cerrados (1 solicitud ganada + 1 parcial)');
    expect(describirConversionEntidad({ ...base, solicitudesGanadas: 2, solicitudesParciales: 0, abiertos: 2 })).toBe('Conversión 25 %: 1 ítem ganado de 4 cerrados (2 solicitudes ganadas + 0 parciales). 2 ítems abiertos no cuentan');
  });
});
