import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Fase de tipografía: Inter se carga desde public/fonts. Estas pruebas evitan que alguien borre o renombre el archivo sin darse cuenta
 * (la aplicación seguiría viéndose bien con la fuente de reserva y nadie lo notaría) o que el preload de index.html apunte a otra ruta.
 */
// Rutas con node:path y no con new URL(..., import.meta.url): Vite reescribe ese patrón como una URL de recurso y no apunta al disco.
const aqui = dirname(fileURLToPath(import.meta.url));
const deAqui = (...partes) => resolve(aqui, ...partes);
const leer = (ruta) => readFileSync(deAqui(ruta), 'utf8').replace(/\r\n/g, '\n');
const css = leer('./fuentes.css');
const bloqueInter = css.match(/@font-face\s*{[^}]*font-family:\s*"Inter";[^}]*}/);
const urlDeLaFuente = bloqueInter?.[0].match(/url\("([^"]+)"\)/)?.[1];

describe('Inter autoalojada (fuentes.css)', () => {
  it('declara el @font-face de Inter con el archivo woff2 y el rango de pesos 100 900', () => {
    expect(bloqueInter).toBeTruthy();
    expect(urlDeLaFuente).toBe('/fonts/inter-latin-wght-normal.woff2');
    expect(bloqueInter[0]).toContain('font-weight: 100 900');
    expect(bloqueInter[0]).toContain('font-display: swap');
    expect(bloqueInter[0]).not.toContain('unicode-range');
  });

  it('el archivo declarado en el @font-face existe en public/ y no está vacío', () => {
    const archivo = deAqui('../../public', `.${urlDeLaFuente}`);
    expect(existsSync(archivo)).toBe(true);
    expect(statSync(archivo).size).toBeGreaterThan(40000);
  });

  it('index.html precarga el mismo archivo con as="font", type="font/woff2" y crossorigin', () => {
    const html = leer('../../index.html');
    const preload = html.match(/<link[^>]*rel="preload"[^>]*>/)?.[0] ?? '';
    expect(preload).toContain(`href="${urlDeLaFuente}"`);
    expect(preload).toContain('as="font"');
    expect(preload).toContain('type="font/woff2"');
    expect(preload).toContain('crossorigin');
  });

  it('la pila --font-sans empieza por Inter y la licencia viaja con la fuente', () => {
    const tokens = leer('./tokens.css');
    expect(tokens).toMatch(/--font-sans:\s*"Inter",/);
    expect(existsSync(deAqui('../../public/fonts/LICENSE-Inter.txt'))).toBe(true);
  });
});
