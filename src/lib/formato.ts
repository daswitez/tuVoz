// useGrouping "always": en español Intl no separa miles con 4 cifras ("6710"); así queda "6.710".
const SEPARAR_MILES = { useGrouping: "always" } as unknown as Intl.NumberFormatOptions;

export function dinero(valor: number | null | undefined, moneda = "BOB") {
  if (valor == null) return "—";
  try {
    return new Intl.NumberFormat("es", { style: "currency", currency: moneda, minimumFractionDigits: 2, ...SEPARAR_MILES }).format(
      Number(valor),
    );
  } catch {
    return `${moneda} ${Number(valor).toFixed(2)}`;
  }
}

/** Para cifras grandes destacadas: sin decimales desde 1.000 y sin la moneda (va aparte, en chico). */
export function cifra(valor: number) {
  const n = Number(valor);
  return new Intl.NumberFormat("es", {
    minimumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2,
    maximumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2,
    ...SEPARAR_MILES,
  }).format(n);
}

export function cantidad(valor: number, unidad?: string) {
  const n = new Intl.NumberFormat("es", { maximumFractionDigits: 3 }).format(Number(valor));
  if (!unidad || unidad === "unidad") return n;
  const plurales: Record<string, string> = { kg: "kg", unidad: "unidades" };
  const u = Number(valor) === 1 ? unidad : (plurales[unidad] ?? (/[aeiou]$/.test(unidad) ? unidad + "s" : unidad + "es"));
  return `${n} ${u}`;
}

export function fecha(iso: string) {
  return new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

/** Convierte un campo de formulario a número; acepta coma decimal. */
export function numeroDeForm(v: FormDataEntryValue | null): number | null {
  if (v == null) return null;
  const s = String(v).trim().replace(",", ".");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}
