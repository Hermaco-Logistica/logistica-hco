// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AvisoFiltrosDashboard } from './AvisoFiltrosDashboard';

afterEach(cleanup);

describe('AvisoFiltrosDashboard', () => {
  it('sin filtros no pinta nada', () => {
    const { container } = render(<AvisoFiltrosDashboard filtros={[]} onQuitar={() => {}} />);
    expect(container.innerHTML).toBe('');
    cleanup();
    expect(render(<AvisoFiltrosDashboard onQuitar={() => {}} />).container.innerHTML).toBe('');
  });

  it('dice "Filtros del dashboard activos:" y la lista de filtros con su texto exacto', () => {
    render(<AvisoFiltrosDashboard filtros={['Resultado: Ganada', 'Seguimiento: En seguimiento (todas)']} onQuitar={() => {}} />);
    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.getByText(/Filtros del dashboard activos/).textContent.replace(/\s+/g, ' ').trim()).toBe('Filtros del dashboard activos: Resultado: Ganada · Seguimiento: En seguimiento (todas)');
  });

  it('el botón "Quitar filtros" llama a onQuitar una vez', () => {
    const onQuitar = vi.fn();
    render(<AvisoFiltrosDashboard filtros={['Resultado: Ganada']} onQuitar={onQuitar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }));
    expect(onQuitar).toHaveBeenCalledTimes(1);
  });

  it('en móvil el botón mide 44 px (h-11) y el texto se parte (break-words)', () => {
    render(<AvisoFiltrosDashboard filtros={['Resultado: Ganada']} onQuitar={() => {}} />);
    expect(screen.getByRole('button', { name: 'Quitar filtros' }).className).toContain('h-11');
    expect(screen.getByText(/Filtros del dashboard activos/).className).toContain('break-words');
  });
});
