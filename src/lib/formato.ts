import { IDIOMA_PREDETERMINADO, LOCALE_INTL, type Idioma } from "@/i18n/config";
import { DICCIONARIOS } from "@/i18n/diccionarios";

// useGrouping "always": en español Intl no separa miles con 4 cifras ("6710"); así queda "6.710".
const SEPARAR_MILES = { useGrouping: "always" } as unknown as Intl.NumberFormatOptions;

export function dinero(valor: number | null | undefined, moneda = "BOB", idioma: Idioma = IDIOMA_PREDETERMINADO) {
  if (valor == null) return "—";
  try {
    return new Intl.NumberFormat(LOCALE_INTL[idioma], {
      style: "currency",
      currency: moneda,
      minimumFractionDigits: 2,
      ...SEPARAR_MILES,
    }).format(Number(valor));
  } catch {
    return `${moneda} ${Number(valor).toFixed(2)}`;
  }
}

/** Para cifras grandes destacadas: sin decimales desde 1.000 y sin la moneda (va aparte, en chico). */
export function cifra(valor: number, idioma: Idioma = IDIOMA_PREDETERMINADO) {
  const n = Number(valor);
  return new Intl.NumberFormat(LOCALE_INTL[idioma], {
    minimumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2,
    maximumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2,
    ...SEPARAR_MILES,
  }).format(n);
}

/** Número con decimales (sin moneda), ej. para montos dentro de tarjetas. */
export function numero(valor: number, idioma: Idioma = IDIOMA_PREDETERMINADO, decimales = 2) {
  return new Intl.NumberFormat(LOCALE_INTL[idioma], {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(Number(valor));
}

/** Nombre visible de una unidad guardada en la base ("metro" → "metres"), en singular o plural. */
export function nombreUnidad(unidad: string, cantidadValor = 1, idioma: Idioma = IDIOMA_PREDETERMINADO) {
  const u = DICCIONARIOS[idioma].unidades[unidad];
  if (u) return Number(cantidadValor) === 1 ? u.uno : u.varios;
  // Unidad libre (escrita por el usuario): se deja tal cual, con plural español simple.
  if (Number(cantidadValor) === 1 || idioma !== "es") return unidad;
  return /[aeiou]$/.test(unidad) ? unidad + "s" : unidad + "es";
}

export function cantidad(valor: number, unidad?: string, idioma: Idioma = IDIOMA_PREDETERMINADO) {
  const n = new Intl.NumberFormat(LOCALE_INTL[idioma], { maximumFractionDigits: 3 }).format(Number(valor));
  if (!unidad || unidad === "unidad") return n;
  return `${n} ${nombreUnidad(unidad, Number(valor), idioma)}`;
}

export function fecha(iso: string, idioma: Idioma = IDIOMA_PREDETERMINADO) {
  return new Intl.DateTimeFormat(LOCALE_INTL[idioma], { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

/** Convierte un campo de formulario a número; acepta coma decimal. */
export function numeroDeForm(v: FormDataEntryValue | null): number | null {
  if (v == null) return null;
  const s = String(v).trim().replace(",", ".");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/** Funciones de formato ya atadas a un idioma (las devuelven useI18n() y obtenerI18n()). */
export function crearFormato(idioma: Idioma) {
  return {
    dinero: (valor: number | null | undefined, moneda?: string) => dinero(valor, moneda, idioma),
    cifra: (valor: number) => cifra(valor, idioma),
    numero: (valor: number, decimales?: number) => numero(valor, idioma, decimales),
    cantidad: (valor: number, unidad?: string) => cantidad(valor, unidad, idioma),
    unidad: (unidad: string, cantidadValor?: number) => nombreUnidad(unidad, cantidadValor, idioma),
    fecha: (iso: string) => fecha(iso, idioma),
    /** Intl.DateTimeFormat con el locale del idioma. */
    fechaCon: (opciones: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALE_INTL[idioma], opciones),
    numeroCon: (opciones: Intl.NumberFormatOptions) => new Intl.NumberFormat(LOCALE_INTL[idioma], opciones),
  };
}

export type Formato = ReturnType<typeof crearFormato>;
