// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

/**
 * Pruebas de CARACTERIZACIÓN del autocompletar de Nueva RFQ y Nuevo Pedido (producto, marca y cliente).
 *
 * Describen el comportamiento actual, no el deseado: existen para poder cambiar el aspecto de las listas de
 * sugerencias (componente compartido) sin tocar por error la búsqueda, el teclado, el debounce, el cierre al
 * perder el foco ni el valor libre. Por eso no miran clases CSS: el resaltado se observa por lo que elige Enter.
 *
 * Cada caso del producto y de la marca corre sobre las dos vistas y sobre las dos disposiciones que cada una
 * pinta a la vez (en jsdom no hay CSS, así que existen las dos): la tarjeta móvil (primera) y la tabla de
 * escritorio (segunda). Los dos conjuntos de campos comparten el mismo estado.
 */

vi.mock('../../firebase', () => ({ db: {}, auth: { currentUser: { uid: 'u1', email: 'v@hermaco.net', displayName: 'Vendedor' } } }));
vi.mock('firebase/firestore', () => ({
  serverTimestamp: vi.fn(), collection: vi.fn(), doc: vi.fn(), runTransaction: vi.fn(), updateDoc: vi.fn(),
  query: vi.fn(), where: vi.fn(), onSnapshot: vi.fn(() => () => {}),
}));
vi.mock('../../emails', () => ({ enviarEvento: vi.fn() }));
vi.mock('../../hooks/useCotizacionesEstancadas', () => ({
  useCotizacionesEstancadas: () => ({ cotizacionesEstancadas: [], tieneBloqueo: false, loading: false }),
}));
vi.mock('../../services/clientesService', () => ({
  buscarClientesGuardados: vi.fn(), guardarClienteSiNoExiste: vi.fn(), normalizarNombreCliente: (n) => n,
}));
vi.mock('../../services/marcasService', () => ({
  buscarMarcasGuardadas: vi.fn(), guardarMarcaSiNoExiste: vi.fn(), normalizarNombreMarca: (n) => n,
}));
vi.mock('../../services/productosSearchService', () => ({ buscarProductos: vi.fn(), guardarProductoLocal: vi.fn() }));

import { NuevaRFQ } from './NuevaRFQ';
import { NuevoPedido } from './NuevoPedido';
import { buscarClientesGuardados, guardarClienteSiNoExiste } from '../../services/clientesService';
import { buscarMarcasGuardadas } from '../../services/marcasService';
import { buscarProductos } from '../../services/productosSearchService';

const PRODUCTOS = [
  { id: 'p1', s: 'SKU-1', n: 'BOMBA UNO', m: 'GRUNDFOS', c: 'BOMBAS' },
  { id: 'p2', s: 'SKU-2', n: 'BOMBA DOS', m: 'SKF', c: 'RODAMIENTOS', local: true },
  { id: 'p3', s: 'SKU-3', n: 'BOMBA TRES', m: 'WEG', c: 'MOTORES' },
];
const MARCAS = [{ id: 'm1', nombre: 'SKF' }, { id: 'm2', nombre: 'SKY' }, { id: 'm3', nombre: 'SKA' }];
const CLIENTES = [{ id: 'c1', nombre: 'KIMBERLY CLARK' }, { id: 'c2', nombre: 'KIMBALL' }];

const montar = (Vista) => render(<MemoryRouter>{React.createElement(Vista, { role: 'vendedor' })}</MemoryRouter>);
const campos = (n) => ({
  producto: screen.getAllByPlaceholderText('SKU o nombre del ítem...')[n],
  marca: screen.getAllByPlaceholderText('Marca...')[n],
});
const cliente = () => screen.getByPlaceholderText('EJ: KIMBERLY CLARK');
// El panel de sugerencias vive dentro del mismo contenedor relativo que su campo.
const panel = (input) => within(input.parentElement);
const escribir = (input, valor) => { fireEvent.focus(input); fireEvent.change(input, { target: { value: valor } }); };
const avanzar = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); await vi.advanceTimersByTimeAsync(0); });
const tecla = (input, key) => fireEvent.keyDown(input, { key });
const diferido = () => { let resolver; const promesa = new Promise((r) => { resolver = r; }); return { promesa, resolver }; };

beforeEach(() => {
  vi.useFakeTimers();
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  buscarProductos.mockReset().mockResolvedValue(PRODUCTOS);
  buscarMarcasGuardadas.mockReset().mockResolvedValue(MARCAS);
  buscarClientesGuardados.mockReset().mockResolvedValue(CLIENTES);
  guardarClienteSiNoExiste.mockReset();
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

const VISTAS = [['Nueva RFQ', NuevaRFQ], ['Nuevo Pedido', NuevoPedido]];
const DISPOSICIONES = [['tarjeta móvil', 0], ['tabla de escritorio', 1]];

describe.each(VISTAS)('Autocompletar de producto y marca: %s', (_nombreVista, Vista) => {
  describe.each(DISPOSICIONES)('%s', (_nombreDisp, n) => {
    const preparar = () => { montar(Vista); return campos(n); };

    describe('producto: mínimo y debounce', () => {
      it('con menos de 3 caracteres no busca, y muestra el valor libre', async () => {
        const { producto } = preparar();
        escribir(producto, 'AB');
        await avanzar(2000);
        expect(buscarProductos).not.toHaveBeenCalled();
        expect(panel(producto).getByText('Sin resultados. Se guardará como texto libre.')).toBeTruthy();
      });

      it('los espacios no cuentan: "AB " tampoco busca', async () => {
        const { producto } = preparar();
        escribir(producto, 'AB ');
        await avanzar(2000);
        expect(buscarProductos).not.toHaveBeenCalled();
      });

      it('con 3 caracteres busca a los 400 ms (no antes) y aparece la lista', async () => {
        const { producto } = preparar();
        escribir(producto, 'ABC');
        await avanzar(399);
        expect(buscarProductos).not.toHaveBeenCalled();
        await avanzar(1);
        expect(buscarProductos).toHaveBeenCalledTimes(1);
        expect(buscarProductos).toHaveBeenCalledWith('ABC');
        const p = panel(producto);
        expect(p.getByText('SKU-1')).toBeTruthy();
        expect(p.getByText('BOMBA UNO')).toBeTruthy();
        expect(p.getByText('GRUNDFOS — BOMBAS')).toBeTruthy();
        expect(p.getByText('SKU-3')).toBeTruthy();
        expect(p.getAllByText('local')).toHaveLength(1);
        expect(p.queryByText(/Sin resultados/)).toBeNull();
      });

      it('seguir escribiendo reinicia el debounce y solo busca el último texto', async () => {
        const { producto } = preparar();
        escribir(producto, 'ABC');
        await avanzar(300);
        escribir(producto, 'ABCD');
        await avanzar(300);
        expect(buscarProductos).not.toHaveBeenCalled();
        await avanzar(100);
        expect(buscarProductos).toHaveBeenCalledTimes(1);
        expect(buscarProductos).toHaveBeenCalledWith('ABCD');
      });

      it('borrar el texto por debajo del mínimo vacía las sugerencias sin buscar', async () => {
        const { producto } = preparar();
        escribir(producto, 'ABC');
        await avanzar(400);
        expect(panel(producto).getByText('SKU-1')).toBeTruthy();
        escribir(producto, 'AB');
        await avanzar(1000);
        expect(buscarProductos).toHaveBeenCalledTimes(1);
        expect(panel(producto).queryByText('SKU-1')).toBeNull();
      });
    });

    describe('marca: mínimo y debounce', () => {
      it('con menos de 2 caracteres no busca y no abre la lista', async () => {
        const { marca } = preparar();
        escribir(marca, 'S');
        await avanzar(2000);
        expect(buscarMarcasGuardadas).not.toHaveBeenCalled();
        expect(panel(marca).queryByText(/No hay coincidencias/)).toBeNull();
      });

      it('con 2 caracteres busca a los 250 ms (no antes) y aparece la lista', async () => {
        const { marca } = preparar();
        escribir(marca, 'SK');
        await avanzar(249);
        expect(buscarMarcasGuardadas).not.toHaveBeenCalled();
        await avanzar(1);
        expect(buscarMarcasGuardadas).toHaveBeenCalledTimes(1);
        expect(buscarMarcasGuardadas).toHaveBeenCalledWith('SK');
        const p = panel(marca);
        expect(p.getByText('SKF')).toBeTruthy();
        expect(p.getByText('SKY')).toBeTruthy();
        expect(p.getByText('SKA')).toBeTruthy();
      });
    });

    describe('teclado en producto', () => {
      const conLista = async () => {
        const campo = preparar();
        escribir(campo.producto, 'ABC');
        await avanzar(400);
        return campo;
      };

      it('Enter sin tocar flechas elige la primera opción (resaltada al llegar la lista), rellena SKU y marca, y cierra', async () => {
        const { producto, marca } = await conLista();
        tecla(producto, 'Enter');
        expect(producto.value).toBe('SKU-1');
        expect(marca.value).toBe('GRUNDFOS');
        expect(panel(producto).queryByText('BOMBA UNO')).toBeNull();
      });

      it('↓ mueve el resaltado hacia abajo y Enter elige esa opción', async () => {
        const { producto, marca } = await conLista();
        tecla(producto, 'ArrowDown');
        tecla(producto, 'Enter');
        expect(producto.value).toBe('SKU-2');
        expect(marca.value).toBe('SKF');
      });

      it('↓ no da la vuelta: en la última opción se queda', async () => {
        const { producto } = await conLista();
        for (let i = 0; i < 6; i += 1) tecla(producto, 'ArrowDown');
        tecla(producto, 'Enter');
        expect(producto.value).toBe('SKU-3');
      });

      it('↑ sube un puesto y en la primera opción se queda (no da la vuelta)', async () => {
        const { producto } = await conLista();
        tecla(producto, 'ArrowDown');
        tecla(producto, 'ArrowDown');
        tecla(producto, 'ArrowUp');
        tecla(producto, 'Enter');
        expect(producto.value).toBe('SKU-2');

        cleanup();
        const otro = preparar().producto;
        escribir(otro, 'ABC');
        await avanzar(400);
        tecla(otro, 'ArrowUp');
        tecla(otro, 'ArrowUp');
        tecla(otro, 'Enter');
        expect(otro.value).toBe('SKU-1');
      });

      it('pasar el ratón por encima de una opción la resalta y Enter elige esa', async () => {
        const { producto } = await conLista();
        const opcion = panel(producto).getByText('SKU-3').closest('button');
        fireEvent.mouseEnter(opcion);
        tecla(producto, 'Enter');
        expect(producto.value).toBe('SKU-3');
      });

      it('Enter con una opción resaltada NO envía el formulario (se cancela el evento)', async () => {
        const { producto } = await conLista();
        const sinCancelar = tecla(producto, 'Enter');
        expect(sinCancelar).toBe(false);
        expect(guardarClienteSiNoExiste).not.toHaveBeenCalled();
      });

      it('Enter sin lista abierta no se cancela (el formulario sigue su curso)', () => {
        const { producto } = preparar();
        const sinCancelar = tecla(producto, 'Enter');
        expect(sinCancelar).toBe(true);
      });

      it('Escape cierra la lista y cancela el evento', async () => {
        const { producto } = await conLista();
        const sinCancelar = tecla(producto, 'Escape');
        expect(sinCancelar).toBe(false);
        expect(panel(producto).queryByText('BOMBA UNO')).toBeNull();
        expect(producto.value).toBe('ABC');
      });

      it('mientras busca, las flechas y Enter no hacen nada', async () => {
        const espera = diferido();
        buscarProductos.mockReturnValue(espera.promesa);
        const { producto } = preparar();
        escribir(producto, 'ABC');
        await avanzar(400);
        tecla(producto, 'ArrowDown');
        expect(tecla(producto, 'Enter')).toBe(true);
        expect(producto.value).toBe('ABC');
      });
    });

    describe('teclado en marca', () => {
      const conLista = async () => {
        const campo = preparar();
        escribir(campo.marca, 'SK');
        await avanzar(250);
        return campo;
      };

      it('Enter elige la primera, ↓ la siguiente, sin dar la vuelta por abajo ni por arriba', async () => {
        const { marca } = await conLista();
        tecla(marca, 'ArrowUp');
        tecla(marca, 'ArrowDown');
        tecla(marca, 'ArrowDown');
        tecla(marca, 'ArrowDown');
        tecla(marca, 'ArrowDown');
        tecla(marca, 'Enter');
        expect(marca.value).toBe('SKA');

        cleanup();
        const otra = preparar().marca;
        escribir(otra, 'SK');
        await avanzar(250);
        tecla(otra, 'ArrowDown');
        tecla(otra, 'ArrowUp');
        tecla(otra, 'ArrowUp');
        tecla(otra, 'Enter');
        expect(otra.value).toBe('SKF');
      });

      it('Enter con opción resaltada elige y no envía el formulario; cierra la lista', async () => {
        const { marca } = await conLista();
        const sinCancelar = tecla(marca, 'Enter');
        expect(sinCancelar).toBe(false);
        expect(marca.value).toBe('SKF');
        expect(guardarClienteSiNoExiste).not.toHaveBeenCalled();
        expect(panel(marca).queryByText('SKY')).toBeNull();
      });

      it('Escape cierra la lista sin cambiar el texto', async () => {
        const { marca } = await conLista();
        expect(tecla(marca, 'Escape')).toBe(false);
        expect(panel(marca).queryByText('SKY')).toBeNull();
        expect(marca.value).toBe('SK');
      });
    });

    describe('clic (onMouseDown)', () => {
      it('mouseDown sobre una opción de producto la elige y cierra la lista', async () => {
        const { producto, marca } = preparar();
        escribir(producto, 'ABC');
        await avanzar(400);
        fireEvent.mouseDown(panel(producto).getByText('SKU-2').closest('button'));
        expect(producto.value).toBe('SKU-2');
        expect(marca.value).toBe('SKF');
        expect(panel(producto).queryByText('BOMBA TRES')).toBeNull();
      });

      it('mouseDown sobre una opción de marca la elige y cierra la lista', async () => {
        const { marca } = preparar();
        escribir(marca, 'SK');
        await avanzar(250);
        fireEvent.mouseDown(panel(marca).getByText('SKY').closest('button'));
        expect(marca.value).toBe('SKY');
        expect(panel(marca).queryByText('SKA')).toBeNull();
      });
    });

    describe('perder el foco', () => {
      it('la lista de producto se cierra a los 200 ms, no antes', async () => {
        const { producto } = preparar();
        escribir(producto, 'ABC');
        await avanzar(400);
        fireEvent.blur(producto);
        await avanzar(199);
        expect(panel(producto).getByText('SKU-1')).toBeTruthy();
        await avanzar(1);
        expect(panel(producto).queryByText('SKU-1')).toBeNull();
      });

      it('la lista de marca se cierra a los 120 ms, no antes', async () => {
        const { marca } = preparar();
        escribir(marca, 'SK');
        await avanzar(250);
        fireEvent.blur(marca);
        await avanzar(119);
        expect(panel(marca).getByText('SKF')).toBeTruthy();
        await avanzar(1);
        expect(panel(marca).queryByText('SKF')).toBeNull();
      });

      it('volver a enfocar un campo con resultados reabre la lista', async () => {
        const { producto } = preparar();
        escribir(producto, 'ABC');
        await avanzar(400);
        fireEvent.blur(producto);
        await avanzar(200);
        expect(panel(producto).queryByText('SKU-1')).toBeNull();
        fireEvent.focus(producto);
        expect(panel(producto).getByText('SKU-1')).toBeTruthy();
      });
    });

    describe('valor libre y catálogo', () => {
      it('sin resultados: "Sin resultados. Se guardará como texto libre." y el botón "Agregar … al catálogo"', async () => {
        buscarProductos.mockResolvedValue([]);
        const { producto } = preparar();
        escribir(producto, 'ZZZ');
        await avanzar(400);
        const p = panel(producto);
        expect(p.getByText('Sin resultados. Se guardará como texto libre.')).toBeTruthy();
        expect(p.getByText('Agregar "ZZZ" al catálogo')).toBeTruthy();
      });

      it('con resultados no se ofrece ni el texto libre ni "Agregar al catálogo"', async () => {
        const { producto } = preparar();
        escribir(producto, 'ABC');
        await avanzar(400);
        const p = panel(producto);
        expect(p.queryByText(/texto libre/)).toBeNull();
        expect(p.queryByText(/al catálogo/)).toBeNull();
      });

      it('"Agregar al catálogo" (mouseDown) cierra la lista y abre el modal con el texto como SKU', async () => {
        buscarProductos.mockResolvedValue([]);
        const { producto } = preparar();
        escribir(producto, 'ZZZ');
        await avanzar(400);
        fireEvent.mouseDown(panel(producto).getByText('Agregar "ZZZ" al catálogo').closest('button'));
        expect(panel(producto).queryByText(/Sin resultados/)).toBeNull();
        expect(screen.getByPlaceholderText('SKU').value).toBe('ZZZ');
      });

      it('marca sin resultados: "No hay coincidencias. Se guardará como nueva al enviar."', async () => {
        buscarMarcasGuardadas.mockResolvedValue([]);
        const { marca } = preparar();
        escribir(marca, 'QQ');
        await avanzar(250);
        expect(panel(marca).getByText('No hay coincidencias. Se guardará como nueva al enviar.')).toBeTruthy();
      });
    });

    describe('estados de cargando, vacío y error', () => {
      it('producto cargando: "Buscando en catálogo..." y, al resolver, la lista', async () => {
        const espera = diferido();
        buscarProductos.mockReturnValue(espera.promesa);
        const { producto } = preparar();
        escribir(producto, 'ABC');
        await avanzar(400);
        const p = panel(producto);
        expect(p.getByText('Buscando en catálogo...')).toBeTruthy();
        expect(p.queryByText(/Sin resultados/)).toBeNull();
        await act(async () => { espera.resolver(PRODUCTOS); });
        expect(p.queryByText('Buscando en catálogo...')).toBeNull();
        expect(p.getByText('SKU-1')).toBeTruthy();
      });

      it('marca cargando: "Buscando marcas guardadas..." y, al resolver, la lista', async () => {
        const espera = diferido();
        buscarMarcasGuardadas.mockReturnValue(espera.promesa);
        const { marca } = preparar();
        escribir(marca, 'SK');
        await avanzar(250);
        const p = panel(marca);
        expect(p.getByText('Buscando marcas guardadas...')).toBeTruthy();
        expect(p.queryByText(/No hay coincidencias/)).toBeNull();
        await act(async () => { espera.resolver(MARCAS); });
        expect(p.queryByText('Buscando marcas guardadas...')).toBeNull();
        expect(p.getByText('SKF')).toBeTruthy();
      });

      it('error al buscar producto: no hay mensaje de error, se trata como "sin resultados" (texto libre)', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        buscarProductos.mockRejectedValue(new Error('caído'));
        const { producto } = preparar();
        escribir(producto, 'ABC');
        await avanzar(400);
        expect(panel(producto).getByText('Sin resultados. Se guardará como texto libre.')).toBeTruthy();
      });

      it('error al buscar marca: "No se pudo buscar marcas guardadas." en lugar de "No hay coincidencias"', async () => {
        buscarMarcasGuardadas.mockRejectedValue(new Error('caído'));
        const { marca } = preparar();
        escribir(marca, 'SK');
        await avanzar(250);
        const p = panel(marca);
        expect(p.getByText('No se pudo buscar marcas guardadas.')).toBeTruthy();
        expect(p.queryByText(/No hay coincidencias/)).toBeNull();
      });
    });
  });
});

describe.each(VISTAS)('Autocompletar de cliente: %s', (_nombreVista, Vista) => {
  it('con menos de 2 caracteres no busca; con 2 busca a los 280 ms y muestra la lista', async () => {
    montar(Vista);
    const campo = cliente();
    escribir(campo, 'K');
    await avanzar(1000);
    expect(buscarClientesGuardados).not.toHaveBeenCalled();
    escribir(campo, 'KI');
    await avanzar(279);
    expect(buscarClientesGuardados).not.toHaveBeenCalled();
    await avanzar(1);
    expect(buscarClientesGuardados).toHaveBeenCalledWith('KI');
    expect(panel(campo).getByText('KIMBERLY CLARK')).toBeTruthy();
    expect(panel(campo).getByText('KIMBALL')).toBeTruthy();
  });

  it('Enter elige la resaltada sin enviar el formulario; ↓ no da la vuelta; clic (mouseDown) elige', async () => {
    montar(Vista);
    const campo = cliente();
    escribir(campo, 'KI');
    await avanzar(280);
    tecla(campo, 'ArrowDown');
    tecla(campo, 'ArrowDown');
    expect(tecla(campo, 'Enter')).toBe(false);
    expect(campo.value).toBe('KIMBALL');
    expect(guardarClienteSiNoExiste).not.toHaveBeenCalled();

    escribir(campo, 'KIM');
    await avanzar(280);
    fireEvent.mouseDown(panel(campo).getByText('KIMBERLY CLARK').closest('button'));
    expect(campo.value).toBe('KIMBERLY CLARK');
  });

  it('se cierra a los 120 ms de perder el foco y Escape también cierra', async () => {
    montar(Vista);
    const campo = cliente();
    escribir(campo, 'KI');
    await avanzar(280);
    fireEvent.blur(campo);
    await avanzar(119);
    expect(panel(campo).getByText('KIMBALL')).toBeTruthy();
    await avanzar(1);
    expect(panel(campo).queryByText('KIMBALL')).toBeNull();

    fireEvent.focus(campo);
    expect(panel(campo).getByText('KIMBALL')).toBeTruthy();
    expect(tecla(campo, 'Escape')).toBe(false);
    expect(panel(campo).queryByText('KIMBALL')).toBeNull();
  });

  it('sin resultados y con error muestra su mensaje', async () => {
    montar(Vista);
    const campo = cliente();
    buscarClientesGuardados.mockResolvedValue([]);
    escribir(campo, 'ZZ');
    await avanzar(280);
    expect(panel(campo).getByText('No hay coincidencias. Se guardará como nuevo al enviar.')).toBeTruthy();

    buscarClientesGuardados.mockRejectedValue(new Error('caído'));
    escribir(campo, 'ZZZ');
    await avanzar(280);
    expect(panel(campo).getByText('No se pudo buscar clientes guardados.')).toBeTruthy();
  });
});
