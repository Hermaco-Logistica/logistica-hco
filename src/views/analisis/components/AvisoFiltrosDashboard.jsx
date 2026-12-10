import React from 'react';
import { Button } from '../../../components/ui/Button';

/**
 * Aviso sobre la lista de solicitudes cuando hay filtros del dashboard activos ("Resultado" o "Seguimiento"): dice cuáles son para que se entienda por qué
 * faltan filas y ofrece "Quitar filtros". No tiene estado: `filtros` son los textos tal como se leen en el dashboard y `onQuitar` lo pone la vista.
 * Sin filtros no pinta nada (no ocupa espacio). Superficie de reposo del repo (`surface`); en móvil el texto se parte en varias líneas y el botón ocupa
 * su propia fila con 44 px de alto, y desde `md` va a la derecha con el alto de los botones de la barra (36 px).
 */
export const AvisoFiltrosDashboard = ({ filtros = [], onQuitar, className = '' }) => {
  if (!filtros.length) return null;
  return (
    <div role="status" className={`surface flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:justify-between md:gap-4 ${className}`}>
      <p className="min-w-0 break-words text-xs text-foreground-muted">
        Filtros del dashboard activos: <span className="font-semibold text-foreground">{filtros.join(' · ')}</span>
      </p>
      <Button variant="secondary" size="sm" onClick={onQuitar} className="h-11 shrink-0 md:h-9">
        Quitar filtros
      </Button>
    </div>
  );
};
