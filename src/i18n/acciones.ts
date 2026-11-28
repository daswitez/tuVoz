"use server";

import { cookies } from "next/headers";
import { COOKIE_IDIOMA, esIdioma } from "./config";

/** Guarda el idioma elegido. El proxy lo lee en cada request y reescribe la ruta a /{idioma}/... */
export async function cambiarIdioma(idioma: string) {
  if (!esIdioma(idioma)) return;
  (await cookies()).set(COOKIE_IDIOMA, idioma, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
}
