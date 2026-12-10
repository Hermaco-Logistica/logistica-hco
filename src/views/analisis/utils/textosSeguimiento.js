/**
 * Textos de "En seguimiento" (F8d): el mismo `title` en la fila del dashboard (escritorio y móvil) y en el encabezado del Directorio de Vendedores.
 * La fase de seguimiento se evalúa sobre las solicitudes cuyo estado calculado es Cotizado, Cotizado Parcial o Pedido Parcial (`faseSeguimiento.js`),
 * así que no todas están en "Respondido por Compras" (solo Cotizado y Cotizado Parcial), y en el Directorio entran en "Cotizadas" por el estado guardado.
 */
export const TITULO_EN_SEGUIMIENTO = 'en revisión, prórroga o vencidas; también están dentro de Cotizadas cuando su estado es Cotizado, Cotizado Parcial o Pedido Parcial';

/** Descripción visible de la fila del dashboard: más corta que la anterior ("Cotizadas en revisión, prórroga o vencidas (ya incluidas en Respondido por Compras)"). */
export const DESCRIPCION_EN_SEGUIMIENTO = 'En revisión, prórroga o vencidas';
