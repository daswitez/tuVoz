import type { Idioma } from "../config";
import { en } from "./en";
import { es, type Diccionario } from "./es";
import { pt } from "./pt";

export type { Diccionario };

export const DICCIONARIOS: Record<Idioma, Diccionario> = { es, en, pt };

/**
 * Traduce un mensaje de error que viene de las funciones SQL (siempre en español).
 * Si no es uno conocido, lo devuelve tal cual.
 */
export function traducirErrorBd(mensaje: string, t: Diccionario): string {
  if (t === es) return mensaje;
  const exacto = t.erroresBd[mensaje];
  if (exacto) return exacto;

  let m = mensaje.match(/^Stock insuficiente de "(.+)" en esta sucursal: hay (.+), se piden (.+)$/);
  if (m) return t.erroresBdPatrones.stockInsuficienteSucursal(m[1], m[2], m[3]);
  m = mensaje.match(/^Stock insuficiente de "(.+)": hay (.+), se piden (.+)$/);
  if (m) return t.erroresBdPatrones.stockInsuficiente(m[1], m[2], m[3]);
  m = mensaje.match(/^En (.+) solo hay (.+) disponibles$/);
  if (m) return t.erroresBdPatrones.soloHay(m[1], m[2]);
  return mensaje;
}
