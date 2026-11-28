"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/cliente";

export type PuntoColumna = {
  /** Texto corto bajo la columna (ej: "lun 24") */
  etiqueta: string;
  /** Texto completo para el tooltip y la tabla (ej: "lunes 24 de noviembre") */
  etiquetaLarga: string;
  valor: number;
  /** Detalle secundario para el tooltip (ej: "3 ventas") */
  detalle?: string;
  /** Marca el periodo en curso (hoy / esta hora) */
  actual?: boolean;
};

const ALTO_GRAFICO = 200;
const ALTO_EJE = 26;
const MARGEN_IZQ = 48;
const MARGEN_DER = 8;
const MARGEN_SUP = 10;

/** Valores "redondos" para el eje Y. */
function ticksBonitos(max: number, cantidad = 4) {
  if (max <= 0) return [0, 1];
  const paso = Math.pow(10, Math.floor(Math.log10(max / cantidad)));
  const multiplicador = [1, 2, 2.5, 5, 10].find((m) => (m * paso * cantidad) >= max) ?? 10;
  const salto = multiplicador * paso;
  const ticks = [];
  for (let v = 0; v <= max + salto * 0.001; v += salto) ticks.push(v);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + salto);
  return ticks;
}


/**
 * Gráfico de columnas de una sola serie (magnitud en el tiempo).
 * Un solo tono, columnas finas con punta redondeada, grilla tenue, tooltip por columna
 * y una tabla equivalente para accesibilidad.
 */
export function GraficoColumnas({
  datos,
  moneda,
  titulo,
}: {
  datos: PuntoColumna[];
  moneda: string;
  titulo: string;
}) {
  const contenedor = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(600);
  const [activo, setActivo] = useState<number | null>(null);
  const { t, f } = useI18n();
  const formatoValor = (v: number) => f.dinero(v, moneda);
  const compacto = f.numeroCon({ notation: "compact", maximumFractionDigits: 1 });
  const completo = f.numeroCon({ maximumFractionDigits: 0 });
  const formatoEje = (v: number) => (v >= 10000 ? compacto.format(v) : completo.format(v));

  useLayoutEffect(() => {
    const el = contenedor.current;
    if (!el) return;
    const obs = new ResizeObserver(([e]) => setAncho(Math.max(240, e.contentRect.width)));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const max = Math.max(0, ...datos.map((d) => d.valor));
  const ticks = ticksBonitos(max);
  const tope = ticks[ticks.length - 1] || 1;
  const anchoPlot = ancho - MARGEN_IZQ - MARGEN_DER;
  const banda = anchoPlot / Math.max(1, datos.length);
  const anchoBarra = Math.max(2, Math.min(24, banda * 0.62));
  const y = (v: number) => MARGEN_SUP + ALTO_GRAFICO - (v / tope) * ALTO_GRAFICO;
  const base = y(0);

  // Etiquetas del eje X: que no se encimen (~44px por etiqueta); se cuentan desde el final para que el periodo actual siempre tenga la suya
  const cadaN = Math.max(1, Math.ceil(44 / banda));

  const punto = activo != null ? datos[activo] : null;
  const xActivo = activo != null ? MARGEN_IZQ + banda * activo + banda / 2 : 0;

  return (
    <figure className="m-0">
      <div ref={contenedor} className="relative" onPointerLeave={() => setActivo(null)}>
        <svg
          width={ancho}
          height={MARGEN_SUP + ALTO_GRAFICO + ALTO_EJE}
          role="img"
          aria-label={t.graficos.maximo(titulo, formatoValor(max))}
          className="block"
        >
          {/* Grilla y eje Y */}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={MARGEN_IZQ} x2={ancho - MARGEN_DER} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#c3c2b7" : "#ebe9e2"} strokeWidth={1} />
              <text x={MARGEN_IZQ - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-suave text-[11px] tabular-nums">
                {formatoEje(t)}
              </text>
            </g>
          ))}

          {datos.map((d, i) => {
            const cx = MARGEN_IZQ + banda * i + banda / 2;
            const alto = base - y(d.valor);
            const r = Math.min(4, alto, anchoBarra / 2);
            const x0 = cx - anchoBarra / 2;
            const x1 = cx + anchoBarra / 2;
            const yTop = base - alto;
            // Punta redondeada arriba, recta en la base
            const camino =
              alto <= 0
                ? ""
                : `M${x0},${base} L${x0},${yTop + r} Q${x0},${yTop} ${x0 + r},${yTop} L${x1 - r},${yTop} Q${x1},${yTop} ${x1},${yTop + r} L${x1},${base} Z`;
            const resaltado = activo === i;
            return (
              <g key={i}>
                {camino && (
                  <path
                    d={camino}
                    fill={d.actual ? "#2a78d6" : "#2b2b2b"}
                    opacity={activo == null || resaltado ? 1 : 0.55}
                    className="transition-opacity"
                  />
                )}
                {/* Zona de hover: toda la banda, más grande que la columna */}
                <rect
                  x={MARGEN_IZQ + banda * i}
                  y={MARGEN_SUP}
                  width={banda}
                  height={ALTO_GRAFICO}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${d.etiquetaLarga}: ${formatoValor(d.valor)}${d.detalle ? `, ${d.detalle}` : ""}`}
                  onPointerEnter={() => setActivo(i)}
                  onPointerMove={() => setActivo(i)}
                  onFocus={() => setActivo(i)}
                  onBlur={() => setActivo(null)}
                  className="cursor-default outline-none"
                />
                {(datos.length - 1 - i) % cadaN === 0 && (
                  <text
                    x={cx}
                    y={base + 17}
                    textAnchor="middle"
                    className={d.actual ? "fill-tinta text-[11px] font-medium" : "fill-suave text-[11px]"}
                  >
                    {d.etiqueta}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {punto && (
          <div
            role="status"
            className="pointer-events-none absolute z-10 -translate-x-1/2 whitespace-nowrap rounded-xl bg-oscuro px-3 py-2 text-xs text-white shadow-lg"
            style={{
              left: Math.min(Math.max(xActivo, 70), ancho - 70),
              top: Math.max(0, y(punto.valor) - 58),
            }}
          >
            <p className="text-sm font-semibold">{formatoValor(punto.valor)}</p>
            <p className="text-white/70">
              {punto.etiquetaLarga}
              {punto.detalle ? ` · ${punto.detalle}` : ""}
            </p>
          </div>
        )}
      </div>

      <details className="mt-2 text-xs text-suave">
        <summary className="cursor-pointer select-none hover:text-tinta">{t.graficos.verComoTabla}</summary>
        <table className="mt-2 w-full text-left">
          <thead>
            <tr className="border-b border-linea">
              <th className="py-1 font-medium">{t.graficos.periodo}</th>
              <th className="py-1 text-right font-medium">{t.comun.total}</th>
              <th className="py-1 text-right font-medium">{t.graficos.detalle}</th>
            </tr>
          </thead>
          <tbody>
            {datos.map((d, i) => (
              <tr key={i} className="border-b border-linea/60">
                <td className="py-1">{d.etiquetaLarga}</td>
                <td className="py-1 text-right tabular-nums text-tinta">{formatoValor(d.valor)}</td>
                <td className="py-1 text-right">{d.detalle ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
