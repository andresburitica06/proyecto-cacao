/**
 * Utilidades compartidas de formateo para la aplicación.
 * Reutiliza una sola instancia de Intl.NumberFormat para evitar instanciaciones repetidas en renders.
 */
const copFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0
});

/** Formatea un valor numérico en pesos colombianos (COP) sin decimales. */
export const formatCOP = (monto: number): string => copFormatter.format(monto);

/** Escapa caracteres especiales de HTML para insertar texto seguro en reportes imprimibles. */
export const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
