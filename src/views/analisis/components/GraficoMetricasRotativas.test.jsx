// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// El anillo anima con useCountUp solo cuando entra en pantalla; en la prueba se muestra ya lleno para poder leer la cifra final.
vi.mock('../../../hooks/useInView', () => ({ useInView: () => ({ ref: { current: null }, isInView: true }), useCountUp: (valor) => Number(valor) || 0 }));

import { GraficoMetricasRotativas as Anillo } from './GraficoMetricasRotativas';
import { MetricasRotativas } from './MetricasRotativas';

/**
 * Anillo móvil y tarjetas rotativas de "Conversión a pedido" e "Incidencia comercial" (F8d, commit 6): el centro del anillo muestra el porcentaje por ítems,
 * "N de M cerrados" (corto para que quepa dentro del anillo con cifras de tres dígitos) y, sin ítems cerrados, "—".
 */
const METRICAS = {
  total: 3, pendientes: 0, ventasPerdidas: 1, ventasPerdidasSolicitudes: 1, rechazos: 0, pedidos: 1,
  tasaConversion: '50.0', tasaVentaPerdida: '25.0', itemsGanados: 2, itemsCerrados: 4, itemsAbiertos: 3, itemsVentaPerdida: 1,
  montoCotizadoTotal: 0, montoPedidoTotal: 0, tiempoCierreInfo: { valor: '---' }, tiempoRespuestaInfo: { valor: '---' }, tiempoVentaPerdidaInfo: { valor: '---' }
};
const SIN_CERRADOS = { ...METRICAS, tasaConversion: null, tasaVentaPerdida: null, itemsGanados: 0, itemsCerrados: 0, itemsAbiertos: 5, itemsVentaPerdida: 0 };

afterEach(() => cleanup());

describe('GraficoMetricasRotativas: anillo de conversión e incidencia', () => {
  it('conversión: 50,0 % en el centro, "2 de 4 cerrados" debajo y el nombre del KPI sin cambio', () => {
    render(<Anillo metricas={METRICAS} modo="normal" />);
    expect(screen.getByText('50.0%')).toBeTruthy();
    expect(screen.getByText('2 de 4 cerrados')).toBeTruthy();
    expect(screen.getByText('Conversión a pedido')).toBeTruthy();
    expect(screen.getByText('Ítems ganados ÷ ítems cerrados')).toBeTruthy();
  });

  it('el title del subtexto trae la fórmula por ítems y los ítems abiertos', () => {
    render(<Anillo metricas={METRICAS} modo="normal" />);
    const titulo = screen.getByText('2 de 4 cerrados').getAttribute('title');
    expect(titulo).toContain('Conversión 50 %: 2 ítems ganados de 4 cerrados');
    expect(titulo).toContain('3 ítems abiertos no cuentan');
  });

  it('incidencia: 25,0 % en el centro y "1 de 4 cerrados" debajo, con la fórmula de ventas perdidas ÷ cerrados', () => {
    render(<Anillo metricas={METRICAS} modo="ventasPerdidas" />);
    expect(screen.getByText('25.0%')).toBeTruthy();
    expect(screen.getByText('1 de 4 cerrados')).toBeTruthy();
    expect(screen.getByText('Incidencia de ventas perdidas')).toBeTruthy();
    expect(screen.getByText('Ítems en venta perdida ÷ ítems cerrados')).toBeTruthy();
    expect(screen.getByText('1 de 4 cerrados').getAttribute('title')).toContain('Incidencia comercial 25 %: 1 ítem en venta perdida de 4 cerrados');
  });

  it('sin ítems cerrados el centro dice "—" (no "0.0%") en los dos modos', () => {
    const { unmount } = render(<Anillo metricas={SIN_CERRADOS} modo="normal" />);
    expect(screen.getByText('—')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/0\.0%|null|NaN/);
    unmount();
    render(<Anillo metricas={SIN_CERRADOS} modo="ventasPerdidas" />);
    expect(screen.getByText('—')).toBeTruthy();
    expect(screen.getByText('0 de 0 cerrados')).toBeTruthy();
  });

  it('con cifras de tres dígitos el subtexto sigue siendo corto ("123 de 456 cerrados")', () => {
    render(<Anillo metricas={{ ...METRICAS, tasaConversion: '27.0', itemsGanados: 123, itemsCerrados: 456 }} modo="normal" />);
    expect(screen.getByText('123 de 456 cerrados')).toBeTruthy();
  });
});

describe('MetricasRotativas: tarjetas sin ítems cerrados', () => {
  it('"Conversión a pedido" muestra "—" sin el signo %, con "0 de 0 ítems cerrados"', () => {
    render(<MetricasRotativas metricas={SIN_CERRADOS} />);
    const tarjeta = screen.getByText('Conversión a pedido').closest('div.rounded-xl');
    expect(tarjeta.querySelector('span.font-mono.text-xl').textContent).toBe('—');
    expect(tarjeta.textContent).not.toContain('%');
    expect(screen.getByText('0 de 0 ítems cerrados')).toBeTruthy();
  });

  it('"Incidencia comercial" muestra "—" sin el signo %, con "0 de 0 ítems cerrados"', () => {
    render(<MetricasRotativas metricas={{ ...SIN_CERRADOS, ventasPerdidas: 2 }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ventas perdidas' }));
    const tarjeta = screen.getByText('Incidencia comercial').closest('div.rounded-xl');
    expect(tarjeta.querySelector('span.font-mono.text-xl').textContent).toBe('—');
    expect(tarjeta.textContent).not.toContain('%');
  });
});
