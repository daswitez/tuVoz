/** Idiomas de la interfaz. El primero es el predeterminado. */
export const IDIOMAS = ["es", "en", "pt"] as const;
export type Idioma = (typeof IDIOMAS)[number];

export const IDIOMA_PREDETERMINADO: Idioma = "es";

/** Cookie donde se recuerda el idioma elegido (la lee el proxy y las server actions). */
export const COOKIE_IDIOMA = "idioma";

export const NOMBRES_IDIOMA: Record<Idioma, string> = {
  es: "Español",
  en: "English",
  pt: "Português",
};

/** Etiqueta BCP 47 para Intl (números, monedas, fechas). */
export const LOCALE_INTL: Record<Idioma, string> = {
  es: "es",
  en: "en",
  pt: "pt-BR",
};

export const esIdioma = (v: unknown): v is Idioma => typeof v === "string" && (IDIOMAS as readonly string[]).includes(v);

/** Elige el idioma a partir del header Accept-Language ("pt-BR,pt;q=0.9,en;q=0.8"). */
export function idiomaDeAcceptLanguage(header: string | null | undefined): Idioma {
  if (!header) return IDIOMA_PREDETERMINADO;
  const preferidos = header
    .split(",")
    .map((parte) => {
      const [tag, q] = parte.trim().split(";q=");
      return { base: tag.toLowerCase().split("-")[0], q: q ? Number(q) : 1 };
    })
    .sort((a, b) => b.q - a.q);
  const elegido = preferidos.find((p) => esIdioma(p.base))?.base;
  return esIdioma(elegido) ? elegido : IDIOMA_PREDETERMINADO;
}
