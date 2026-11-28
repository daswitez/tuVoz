"use client";

import clsx from "clsx";
import { useI18n } from "@/i18n/cliente";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

/** Variación porcentual vs el periodo anterior (null si no hay base para comparar). */
export function variacion(actual: number, previo: number) {
  if (previo === 0) return actual === 0 ? 0 : null;
  return ((actual - previo) / previo) * 100;
}

/**
 * Tarjeta de indicador: etiqueta · valor · variación vs periodo anterior.
 * La variación lleva flecha + signo + texto (nunca solo color).
 */
export function TarjetaKpi({
  etiqueta,
  ayuda,
  valor,
  delta,
  comparadoCon,
  nota,
  destacada,
  unidad,
}: {
  etiqueta: string;
  /** Explicación corta en palabras simples, debajo del título. */
  ayuda?: string;
  valor: string;
  /** Moneda u otra unidad, se muestra chica al lado del valor. */
  unidad?: string;
  delta?: number | null;
  comparadoCon: string;
  nota?: string;
  destacada?: boolean;
}) {
  const { t, f } = useI18n();
  const Icono = delta == null || Math.abs(delta) < 0.5 ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight;
  const igual = delta != null && Math.abs(delta) < 0.5;
  const texto =
    delta == null
      ? null
      : igual
        ? t.inicio.kpi.igual
        : t.inicio.kpi.masMenos(f.numeroCon({ maximumFractionDigits: 0 }).format(Math.abs(delta)), delta > 0);
  const pie =
    nota ?? (delta === null ? t.inicio.kpi.sinDatos(comparadoCon) : delta === undefined ? null : t.inicio.kpi.que(comparadoCon));

  return (
    <div className={clsx("rounded-3xl p-5 ring-1 ring-black/5", destacada ? "bg-oscuro text-white" : "bg-white")}>
      <p className={clsx("text-sm font-medium", destacada ? "text-white/80" : "text-tinta")}>{etiqueta}</p>
      {ayuda && <p className={clsx("text-xs", destacada ? "text-white/55" : "text-suave")}>{ayuda}</p>}
      <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5 break-words">
        <span className="text-3xl font-semibold tracking-tight">{valor}</span>
        {unidad && <span className={clsx("text-sm font-medium", destacada ? "text-white/60" : "text-suave")}>{unidad}</span>}
      </p>
      <p className={clsx("mt-2 flex flex-wrap items-center gap-1.5 text-xs", destacada ? "text-white/60" : "text-suave")}>
        {texto && (
          <span
            className={clsx(
              "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium",
              delta == null || Math.abs(delta) < 0.5
                ? destacada
                  ? "bg-white/10 text-white/80"
                  : "bg-fondo text-suave"
                : delta > 0
                  ? "bg-[#e3f1e3] text-[#006300]"
                  : "bg-[#fbe4e4] text-[#b42b2b]",
            )}
          >
            <Icono className="size-3" aria-hidden />
            {texto}
          </span>
        )}
        {pie && <span>{pie}</span>}
      </p>
    </div>
  );
}

/**
 * Barras horizontales ordenadas (mayor primero), un solo tono.
 * Para comparar partes: categorías, productos, vendedores, sucursales.
 */
export function BarrasRanking({
  filas,
  moneda,
  vacio,
}: {
  filas: { nombre: string; valor: number; detalle?: string }[];
  /** Los valores son montos en esta moneda. */
  moneda: string;
  vacio?: string;
}) {
  const { t, f } = useI18n();
  const formatoValor = (v: number) => f.dinero(v, moneda);
  if (!filas.length) return <p className="py-6 text-center text-sm text-suave">{vacio ?? t.graficos.sinDatos}</p>;
  const max = Math.max(...filas.map((f) => f.valor), 1);
  const total = filas.reduce((s, f) => s + f.valor, 0);

  return (
    <ul className="space-y-3">
      {filas.map((f) => (
        <li key={f.nombre} className="group" title={`${f.nombre}: ${formatoValor(f.valor)}`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{f.nombre}</span>
            <span className="shrink-0 font-medium tabular-nums">{formatoValor(f.valor)}</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-2.5 flex-1">
              <div
                className="h-full rounded-r-[4px] bg-oscuro transition-opacity group-hover:opacity-80"
                style={{ width: `${Math.max(1.5, (f.valor / max) * 100)}%` }}
              />
            </div>
            <span className="w-28 shrink-0 text-right text-xs text-suave">
              {f.detalle ? `${f.detalle} · ` : ""}
              {total > 0 ? `${Math.round((f.valor / total) * 100)}%` : ""}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

// Paleta categórica validada (slots 1-3): azul, naranja, aqua.
const CATEGORICOS = ["#2a78d6", "#eb6834", "#1baf7a"];
// Texto dentro de cada color (blanco salvo donde no contrasta)
const TINTA_SOBRE = ["#ffffff", "#ffffff", "#0b0b0b"];

/**
 * Barra segmentada alta: un total dividido en ≤ 3 partes, con su % impreso
 * si entra y una leyenda con los nombres y cantidades.
 */
export function BarraSegmentada({ partes }: { partes: { nombre: string; valor: number }[] }) {
  const { t } = useI18n();
  const total = partes.reduce((s, p) => s + p.valor, 0);
  if (!total) return <p className="py-6 text-center text-sm text-suave">{t.graficos.sinVentas}</p>;

  return (
    <div>
      <div className="flex h-7 w-full gap-[2px]" role="img" aria-label={partes.map((p) => `${p.nombre}: ${p.valor}`).join(", ")}>
        {partes.map((p, i) => {
          const pct = (p.valor / total) * 100;
          if (!p.valor) return null;
          return (
            <div
              key={p.nombre}
              title={`${p.nombre}: ${p.valor} (${Math.round(pct)}%)`}
              className="flex items-center overflow-hidden rounded-[4px] px-2 text-xs font-medium"
              style={{ width: `${pct}%`, background: CATEGORICOS[i], color: TINTA_SOBRE[i] }}
            >
              {pct >= 12 ? `${Math.round(pct)}%` : ""}
            </div>
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-suave">
        {partes.map((p, i) => (
          <li key={p.nombre} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px]" style={{ background: CATEGORICOS[i] }} />
            <span className="text-tinta">{p.nombre}</span> {p.valor}
          </li>
        ))}
      </ul>
    </div>
  );
}
