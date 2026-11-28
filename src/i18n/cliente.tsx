"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { crearFormato } from "@/lib/formato";
import { IDIOMA_PREDETERMINADO, type Idioma } from "./config";
import { DICCIONARIOS } from "./diccionarios";

const Contexto = createContext<Idioma>(IDIOMA_PREDETERMINADO);

/** Lo pone el layout raíz con el idioma de la ruta; los componentes cliente leen con useI18n(). */
export function ProveedorIdioma({ idioma, children }: { idioma: Idioma; children: ReactNode }) {
  return <Contexto.Provider value={idioma}>{children}</Contexto.Provider>;
}

export function useI18n() {
  const idioma = useContext(Contexto);
  return useMemo(() => ({ idioma, t: DICCIONARIOS[idioma], f: crearFormato(idioma) }), [idioma]);
}
