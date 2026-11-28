import "server-only";
import { cookies, headers } from "next/headers";
import { lang } from "next/root-params";
import { crearFormato } from "@/lib/formato";
import { COOKIE_IDIOMA, IDIOMA_PREDETERMINADO, esIdioma, idiomaDeAcceptLanguage, type Idioma } from "./config";
import { DICCIONARIOS } from "./diccionarios";

function paquete(idioma: Idioma) {
  return { idioma, t: DICCIONARIOS[idioma], f: crearFormato(idioma) };
}

/**
 * Para Server Components y generateMetadata: el idioma sale del segmento raíz /[lang]
 * (el proxy reescribe /ventas → /es/ventas), así que no hace falta leer cookies.
 */
export async function obtenerI18n() {
  const valor = await lang();
  return paquete(esIdioma(valor) ? valor : IDIOMA_PREDETERMINADO);
}

/**
 * Para Server Actions y Route Handlers, donde next/root-params no está disponible:
 * usa la cookie que deja el proxy (o el navegador si todavía no existe).
 */
export async function i18nAccion() {
  const guardado = (await cookies()).get(COOKIE_IDIOMA)?.value;
  if (esIdioma(guardado)) return paquete(guardado);
  return paquete(idiomaDeAcceptLanguage((await headers()).get("accept-language")));
}
