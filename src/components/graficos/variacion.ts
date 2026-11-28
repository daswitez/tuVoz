/**
 * Variación porcentual vs el periodo anterior (null si no hay base para comparar).
 * Va aparte de basicos.tsx (que es "use client") porque el panel la llama desde el servidor.
 */
export function variacion(actual: number, previo: number) {
  if (previo === 0) return actual === 0 ? 0 : null;
  return ((actual - previo) / previo) * 100;
}
