// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';

// La fase de seguimiento se declara en el dato (`fase`) para no armar fechas de prórroga; el resto del módulo es el real.
vi.mock('../../../utils/faseSeguimiento', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, obtenerFaseSolicitudCacheada: (s) => (s.fase ? { fase: s.fase } : null) };
});

import { FASES_SEGUIMIENTO } from '../../../utils/faseSeguimiento';
import {
  CLAVE_FILTRO_SEGUIMIENTO,
  OPCIONES_SEGUIMIENTO,
  aplicarFiltrosDashboard,
  coincideSeguimiento,
  esSeguimientoValido,
  etiquetaSeguimiento,
  textosFiltrosDashboard,
  useFiltroSeguimiento,
  useFiltrosDashboard
} from './filtrosDashboardLista';
import { CLAVE_FILTRO_RESULTADO } from './filtroResultado';
import { RESULTADO_SOLICITUD } from '../../../utils/resultadoSolicitud';

const FASE = Object.keys(FASES_SEGUIMIENTO)[0];
const OTRA_FASE = Object.keys(FASES_SEGUIMIENTO)[1];
const item = (estadoItem) => ({ desc: 'a', marca: 'X', cant: 1, estadoItem, precio: 10, fob: 10 });
const sol = (id, estado, productos, extra = {}) => ({ id, estado, productos, ...extra });

const GANADA = sol('g', 'Pedido', [item('Pedido')]);
const GANADA_EN_SEGUIMIENTO = sol('gs', 'Pedido', [item('Pedido')], { fase: FASE });
const EN_CURSO = sol('c', 'Cotizado', [item('Cotizado')]);
const EN_CURSO_EN_SEGUIMIENTO = sol('cs', 'Cotizado', [item('Cotizado')], { fase: FASE });
const EN_CURSO_OTRA_FASE = sol('co', 'Cotizado', [item('Cotizado')], { fase: OTRA_FASE });
// El campo guardado dice Ganada, pero los ítems dicen En curso: el filtro no debe leer `resultado`.
const GUARDADO_DESFASADO = sol('d', 'Cotizado', [item('Cotizado')], { resultado: 'Ganada' });
const TODAS = [GANADA, GANADA_EN_SEGUIMIENTO, EN_CURSO, EN_CURSO_EN_SEGUIMIENTO, EN_CURSO_OTRA_FASE, GUARDADO_DESFASADO];
const ids = (lista) => lista.map((s) => s.id);

beforeEach(() => sessionStorage.clear());
afterEach(cleanup);

describe('seguimiento: valores y textos', () => {
  it('las opciones son "En seguimiento (todas)" y una por fase, con la etiqueta del dashboard', () => {
    expect(OPCIONES_SEGUIMIENTO[0]).toEqual({ value: 'todas', label: 'En seguimiento (todas)' });
    expect(OPCIONES_SEGUIMIENTO.slice(1).map((o) => o.value)).toEqual(Object.keys(FASES_SEGUIMIENTO));
    expect(etiquetaSeguimiento(FASE)).toBe(FASES_SEGUIMIENTO[FASE].etiqueta);
    expect(etiquetaSeguimiento('zzz')).toBe('');
  });

  it('solo "todas" y las fases son valores válidos', () => {
    expect(esSeguimientoValido('todas')).toBe(true);
    expect(esSeguimientoValido(FASE)).toBe(true);
    ['', 'zzz', 'completo', undefined, null].forEach((v) => expect(esSeguimientoValido(v)).toBe(false));
  });

  it('"todas" pide cualquier fase, una fase pide esa fase y sin filtro pasa todo', () => {
    expect(coincideSeguimiento(EN_CURSO, '')).toBe(true);
    expect(coincideSeguimiento(EN_CURSO, 'todas')).toBe(false);
    expect(coincideSeguimiento(EN_CURSO_EN_SEGUIMIENTO, 'todas')).toBe(true);
    expect(coincideSeguimiento(EN_CURSO_EN_SEGUIMIENTO, FASE)).toBe(true);
    expect(coincideSeguimiento(EN_CURSO_OTRA_FASE, FASE)).toBe(false);
  });
});

describe('aplicarFiltrosDashboard', () => {
  it('sin filtros devuelve la misma lista', () => {
    expect(aplicarFiltrosDashboard(TODAS, {})).toBe(TODAS);
    expect(aplicarFiltrosDashboard(TODAS)).toBe(TODAS);
    expect(aplicarFiltrosDashboard(TODAS, { resultado: '', seguimiento: '' })).toBe(TODAS);
  });

  it('"Resultado" filtra por el resultado calculado de los ítems, no por el guardado', () => {
    expect(ids(aplicarFiltrosDashboard(TODAS, { resultado: RESULTADO_SOLICITUD.GANADA }))).toEqual(['g', 'gs']);
    expect(ids(aplicarFiltrosDashboard(TODAS, { resultado: RESULTADO_SOLICITUD.EN_CURSO }))).toEqual(['c', 'cs', 'co', 'd']);
  });

  it('"Seguimiento" filtra por la fase', () => {
    expect(ids(aplicarFiltrosDashboard(TODAS, { seguimiento: 'todas' }))).toEqual(['gs', 'cs', 'co']);
    expect(ids(aplicarFiltrosDashboard(TODAS, { seguimiento: FASE }))).toEqual(['gs', 'cs']);
  });

  it('con los dos filtros deja solo lo que cumple ambos', () => {
    expect(ids(aplicarFiltrosDashboard(TODAS, { resultado: RESULTADO_SOLICITUD.EN_CURSO, seguimiento: FASE }))).toEqual(['cs']);
    expect(ids(aplicarFiltrosDashboard(TODAS, { resultado: RESULTADO_SOLICITUD.GANADA, seguimiento: OTRA_FASE }))).toEqual([]);
  });
});

describe('textosFiltrosDashboard', () => {
  it('dice cada filtro como se lee en el dashboard y no dice nada sin filtros', () => {
    expect(textosFiltrosDashboard({})).toEqual([]);
    expect(textosFiltrosDashboard({ resultado: RESULTADO_SOLICITUD.GANADA })).toEqual(['Resultado: Ganada']);
    expect(textosFiltrosDashboard({ seguimiento: 'todas' })).toEqual(['Seguimiento: En seguimiento (todas)']);
    expect(textosFiltrosDashboard({ resultado: RESULTADO_SOLICITUD.GANADA_PARCIAL, seguimiento: FASE })).toEqual(['Resultado: Ganada parcial', `Seguimiento: ${FASES_SEGUIMIENTO[FASE].etiqueta}`]);
  });
});

describe('hooks de sesión', () => {
  it('useFiltroSeguimiento lee la clave del dashboard y descarta un valor viejo', () => {
    sessionStorage.setItem(CLAVE_FILTRO_SEGUIMIENTO, JSON.stringify('zzz'));
    const { result } = renderHook(() => useFiltroSeguimiento());
    expect(result.current[0]).toBe('');
    expect(JSON.parse(sessionStorage.getItem(CLAVE_FILTRO_SEGUIMIENTO))).toBe('');
  });

  it('useFiltroSeguimiento no entrega el valor viejo ni en el primer pintado', () => {
    sessionStorage.setItem(CLAVE_FILTRO_SEGUIMIENTO, JSON.stringify('zzz'));
    const vistos = [];
    renderHook(() => { const r = useFiltroSeguimiento(); vistos.push(r[0]); return r; });
    expect(vistos[0]).toBe('');
    expect(vistos.every((v) => v === '')).toBe(true);
  });

  it('useFiltroSeguimiento conserva un valor válido', () => {
    sessionStorage.setItem(CLAVE_FILTRO_SEGUIMIENTO, JSON.stringify(FASE));
    const { result } = renderHook(() => useFiltroSeguimiento());
    expect(result.current[0]).toBe(FASE);
    expect(JSON.parse(sessionStorage.getItem(CLAVE_FILTRO_SEGUIMIENTO))).toBe(FASE);
  });

  it('useFiltrosDashboard descarta el valor viejo de "Resultado" y no lo cuenta en los textos', () => {
    sessionStorage.setItem(CLAVE_FILTRO_RESULTADO, JSON.stringify('completo'));
    const { result } = renderHook(() => useFiltrosDashboard());
    expect(result.current.resultado).toBe('');
    expect(result.current.textos).toEqual([]);
    expect(JSON.parse(sessionStorage.getItem(CLAVE_FILTRO_RESULTADO))).toBe('');
  });

  it('quitar limpia las dos claves de sesión y deja los textos vacíos', () => {
    sessionStorage.setItem(CLAVE_FILTRO_RESULTADO, JSON.stringify(RESULTADO_SOLICITUD.GANADA));
    sessionStorage.setItem(CLAVE_FILTRO_SEGUIMIENTO, JSON.stringify('todas'));
    const { result } = renderHook(() => useFiltrosDashboard());
    expect(result.current.textos).toEqual(['Resultado: Ganada', 'Seguimiento: En seguimiento (todas)']);
    act(() => result.current.quitar());
    expect(result.current.textos).toEqual([]);
    expect(JSON.parse(sessionStorage.getItem(CLAVE_FILTRO_RESULTADO))).toBe('');
    expect(JSON.parse(sessionStorage.getItem(CLAVE_FILTRO_SEGUIMIENTO))).toBe('');
  });
});
