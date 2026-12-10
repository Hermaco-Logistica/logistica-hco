// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

import { AnalisisEstadisticasMobile as Movil } from './AnalisisEstadisticasMobile';
import { getRoleTheme } from './theme';
import { reiniciarCapasParaPruebas } from '../../components/filtros/capasAtras';

/**
 * Listas "Rendimiento por Vendedor" y "Top Clientes" del dashboard móvil (F8d, commit 5): cada fila muestra la conversión por ítems (ítems ganados ÷
 * cerrados, el mismo cálculo de los Directorios), con etiqueta neutra, "—" en tono suave si no hay ítems cerrados y el texto "N ítems abiertos no cuentan"
 * en el title. Antes la fila dividía `pedidos` entre un campo `cotizadas` que `topClientes` no trae (siempre daba 0 %) y la etiqueta visible era el
 * porcentaje de solicitudes en estado Pedido sobre el total, en verde.
 */
const CERO = { valor: '---', unidad: '' };
const METRICAS = {
  total: 0, pendientes: 0, anuladas: 0, anuladasParcial: 0, ventasPerdidas: 0, rechazos: 0, ventasPerdidasSolicitudes: 0, tasaVentaPerdida: 0,
  cotizadas: 0, cotizadasCompletas: 0, cotizadasParciales: 0, respondidasCompletas: 0, respondidasParciales: 0, pedidos: 0, pedidosCompletos: 0,
  pedidosParciales: 0, pedidosConAnulaciones: 0, cotizadasConAnulaciones: 0, tasaConversion: 0, montoCotizadoTotal: 0, montoPedidoTotal: 0,
  tiempoCierreInfo: CERO, tiempoRespuestaInfo: CERO, tiempoVentaPerdidaInfo: CERO, enSeguimiento: { solicitudes: 0, items: 0, monto: 0, porFase: {} }
};
const conv = (ganadas, cerrados, abiertos, solicitudesGanadas = ganadas, solicitudesParciales = 0) => ({
  ganadas, cerrados, abiertos, conversion: cerrados > 0 ? (ganadas / cerrados) * 100 : null, solicitudesGanadas, solicitudesParciales
});
// "Bombas del Sur": 4 solicitudes y 1 pedido (la fila que antes mostraba "0% conv"): 1 ítem ganado de 2 cerrados, 2 abiertos
const BOMBAS = { clave: 'bombasdelsur', cliente: 'Bombas del Sur', total: 4, pedidos: 1, pedidosParciales: 0, ...conv(1, 2, 2) };
const SOLO_ABIERTOS = { clave: 'soloabiertos', cliente: 'Solo Abiertos', total: 3, pedidos: 0, pedidosParciales: 0, ...conv(0, 0, 3) };
const ANA = { clave: 'ana', nombre: 'Ana', total: 10, cotizadas: 8, pedidos: 2, pedidosParciales: 1, ...conv(3, 12, 4, 2, 1) };
const SIN_CERRADOS = { clave: 'luis', nombre: 'Luis', total: 5, cotizadas: 5, pedidos: 0, pedidosParciales: 0, ...conv(0, 0, 5) };

const mm = (matches) => { window.matchMedia = () => ({ matches, addEventListener() {}, removeEventListener() {} }); };
const matchMediaOriginal = window.matchMedia;
const montar = ({ topClientes = [BOMBAS, SOLO_ABIERTOS], statsVendedores = [ANA, SIN_CERRADOS] } = {}) => {
  mm(true);
  return render(
    <Movil
      theme={getRoleTheme('comprador')} role="comprador" periodo="30d" setPeriodo={() => {}} metricas={METRICAS} statsVendedores={statsVendedores}
      topClientes={topClientes} topProductos={[]} statsLogistica={{ total: 0, enTransito: 0, enAduana: 0, entregadas: 0 }} puedeVerLogistica={false}
      formatearDinero={(v) => `$${v}`} navigate={() => {}} resetPage={() => {}}
    />
  );
};
const tarjeta = (titulo) => screen.getByText(titulo).closest('.surface');
const filaDe = (titulo, nombre) => [...tarjeta(titulo).querySelectorAll('div.divide-y > div')].find((f) => f.textContent.includes(nombre));
const etiquetaConversion = (fila) => [...fila.querySelectorAll('[title]')].find((e) => e.getAttribute('title').startsWith('Conversión ') || e.getAttribute('title').startsWith('Sin ítems cerrados'));

beforeEach(() => {
  globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
});
afterEach(() => { cleanup(); reiniciarCapasParaPruebas(); window.matchMedia = matchMediaOriginal; });

describe('AnalisisEstadisticasMobile: conversión por ítems en Top Clientes', () => {
  it('un cliente con 4 solicitudes y 1 pedido muestra su conversión por ítems (50 %), no "0%" ni el 25 % de solicitudes en Pedido', () => {
    montar();
    const fila = filaDe('Top Clientes', 'Bombas del Sur');
    const etiqueta = etiquetaConversion(fila);
    expect(etiqueta.textContent).toBe('50%');
    expect(fila.textContent).not.toContain('25%');
    expect(document.body.textContent).not.toMatch(/0% conv/);
  });

  it('el title es el texto de la conversión de los Directorios, con las solicitudes ganadas y los ítems abiertos', () => {
    montar();
    expect(etiquetaConversion(filaDe('Top Clientes', 'Bombas del Sur')).getAttribute('title'))
      .toBe('Conversión 50 %: 1 ítem ganado de 2 cerrados (1 solicitud ganada + 0 parciales). 2 ítems abiertos no cuentan');
  });

  it('un cliente sin ítems cerrados muestra "—" en tono suave (no "0%") y su title lo explica', () => {
    montar();
    const etiqueta = etiquetaConversion(filaDe('Top Clientes', 'Solo Abiertos'));
    expect(etiqueta.textContent).toBe('—');
    expect(etiqueta.className).toContain('suave');
    expect(etiqueta.getAttribute('title')).toBe('Sin ítems cerrados: no hay conversión (0 solicitudes ganadas + 0 parciales). 3 ítems abiertos no cuentan');
  });

  it('la etiqueta es neutra, ya no el tono "exito" fijo', () => {
    montar();
    const etiqueta = etiquetaConversion(filaDe('Top Clientes', 'Bombas del Sur'));
    expect(etiqueta.className).toContain('neutral');
    expect(etiqueta.className).not.toMatch(/exito|emerald/);
  });
});

describe('AnalisisEstadisticasMobile: conversión por ítems en Rendimiento por Vendedor', () => {
  it('Ana: 3 de 12 ítems cerrados dan 25 %, en tono neutro y con el title de los Directorios', () => {
    montar();
    const etiqueta = etiquetaConversion(filaDe('Rendimiento por Vendedor', 'Ana'));
    expect(etiqueta.textContent).toBe('25%');
    expect(etiqueta.className).toContain('neutral');
    expect(etiqueta.getAttribute('title')).toBe('Conversión 25 %: 3 ítems ganados de 12 cerrados (2 solicitudes ganadas + 1 parcial). 4 ítems abiertos no cuentan');
  });

  it('un vendedor sin ítems cerrados muestra "—" en tono suave', () => {
    montar();
    const etiqueta = etiquetaConversion(filaDe('Rendimiento por Vendedor', 'Luis'));
    expect(etiqueta.textContent).toBe('—');
    expect(etiqueta.className).toContain('suave');
  });

  it('sin datos las dos listas muestran su aviso y no hay etiquetas de conversión', () => {
    montar({ topClientes: [], statsVendedores: [] });
    expect(screen.getByText('No hay datos para mostrar')).toBeTruthy();
    expect(screen.getByText('No hay clientes en el período')).toBeTruthy();
  });
});
