import { NextResponse, type NextRequest } from "next/server";
import { actualizarSesion } from "@/lib/supabase/proxy";
import { COOKIE_IDIOMA, esIdioma, idiomaDeAcceptLanguage } from "@/i18n/config";

const UN_ANO = 60 * 60 * 24 * 365;

/**
 * 1. Refresca la sesión de Supabase y protege las rutas privadas.
 * 2. Idioma: las URLs no llevan prefijo (/ventas). Se elige el idioma (cookie o navegador)
 *    y se reescribe por dentro a /{idioma}/ventas, que es donde viven las páginas.
 */
export async function proxy(request: NextRequest) {
  const ruta = request.nextUrl.pathname;

  // Alguien entró con prefijo (/en/ventas): se guarda ese idioma y se limpia la URL.
  const prefijo = ruta.split("/")[1];
  if (esIdioma(prefijo)) {
    const url = request.nextUrl.clone();
    url.pathname = ruta.slice(prefijo.length + 1) || "/";
    const res = NextResponse.redirect(url);
    res.cookies.set(COOKIE_IDIOMA, prefijo, { path: "/", sameSite: "lax", maxAge: UN_ANO });
    return res;
  }

  const guardado = request.cookies.get(COOKIE_IDIOMA)?.value;
  const idioma = esIdioma(guardado) ? guardado : idiomaDeAcceptLanguage(request.headers.get("accept-language"));
  // Así las server actions de este mismo request ya ven el idioma elegido.
  if (guardado !== idioma) request.cookies.set(COOKIE_IDIOMA, idioma);

  const sesion = await actualizarSesion(request);

  // Redirecciones (login, etc.) y rutas que no son páginas (/auth/confirm) no se reescriben.
  const res =
    sesion.headers.has("location") || ruta.startsWith("/auth/")
      ? sesion
      : copiarDe(sesion, NextResponse.rewrite(new URL(`/${idioma}${ruta}${request.nextUrl.search}`, request.url), { request }));

  if (guardado !== idioma) res.cookies.set(COOKIE_IDIOMA, idioma, { path: "/", sameSite: "lax", maxAge: UN_ANO });
  return res;
}

/** Pasa las cookies y headers que dejó Supabase (sesión refrescada, no-cache) a la respuesta reescrita. */
function copiarDe(origen: NextResponse, destino: NextResponse) {
  origen.cookies.getAll().forEach((c) => destino.cookies.set(c));
  origen.headers.forEach((valor, clave) => {
    if (clave.startsWith("x-middleware-") || clave === "set-cookie") return;
    destino.headers.set(clave, valor);
  });
  return destino;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
