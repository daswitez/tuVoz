import Link from "next/link";
import { Suspense } from "react";
import clsx from "clsx";
import { AlertTriangle } from "lucide-react";
import { obtenerContexto } from "@/lib/contexto";
import { cantidad, cifra, dinero, fecha } from "@/lib/formato";
import { Cargando, Encabezado, Tarjeta } from "@/components/ui";
import { GraficoColumnas, type PuntoColumna } from "@/components/graficos/columnas";
import { BarraSegmentada, BarrasRanking, TarjetaKpi, variacion } from "@/components/graficos/basicos";

const PERIODOS = [
  { id: "hoy", nombre: "Hoy", comparado: "ayer" },
  { id: "7d", nombre: "7 días", comparado: "los 7 días anteriores" },
  { id: "30d", nombre: "30 días", comparado: "los 30 días anteriores" },
  { id: "mes", nombre: "Este mes", comparado: "el periodo anterior" },
  { id: "90d", nombre: "90 días", comparado: "los 90 días anteriores" },
] as const;
type IdPeriodo = (typeof PERIODOS)[number]["id"];

type Totales = { ventas: number; total: number; ganancia: number; ventas_con_costo: number };
type Resumen = {
  agrupar: "hora" | "dia" | "semana";
  desde: string;
  hasta: string;
  hora_actual: number;
  actual: Totales;
  previo: Totales;
  serie: { inicio: string; total: number; ventas: number }[];
  categorias: { nombre: string; total: number }[];
  productos: { nombre: string; unidad: string; cantidad: number; total: number }[];
  sucursales: { nombre: string; total: number; ventas: number }[];
  vendedores: { nombre: string; total: number; ventas: number }[];
  origen: { manual: number; chat: number; voz: number };
};

export default function DashboardPage({ searchParams }: PageProps<"/">) {
  return (
    <>
      <Encabezado titulo="Dashboard" subtitulo="Cómo le está yendo a tu negocio" />
      <Suspense fallback={<Cargando filas={5} />}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** "2026-11-24T14:00:00" (hora local del negocio, sin zona) → Date local sin conversiones. */
function fechaLocal(s: string) {
  const [d, t = "00:00"] = s.split("T");
  const [a, m, dia] = d.split("-").map(Number);
  return new Date(a, m - 1, dia, Number(t.slice(0, 2)));
}

function armarSerie(r: Resumen, periodo: IdPeriodo): PuntoColumna[] {
  const fCorta = new Intl.DateTimeFormat("es", { day: "numeric", month: "numeric" });
  const fDiaSemana = new Intl.DateTimeFormat("es", { weekday: "short", day: "numeric" });
  const fLarga = new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long" });
  const hasta = fechaLocal(r.hasta);

  return r.serie.map((p) => {
    const f = fechaLocal(p.inicio);
    const detalle = `${p.ventas} ${p.ventas === 1 ? "venta" : "ventas"}`;
    if (r.agrupar === "hora") {
      const h = f.getHours();
      return {
        etiqueta: `${h}h`,
        etiquetaLarga: `${String(h).padStart(2, "0")}:00 – ${String(h).padStart(2, "0")}:59`,
        valor: Number(p.total),
        detalle,
        actual: h === r.hora_actual,
      };
    }
    if (r.agrupar === "semana") {
      const fin = new Date(f);
      fin.setDate(fin.getDate() + 6);
      return {
        etiqueta: fCorta.format(f),
        etiquetaLarga: `Semana del ${fCorta.format(f)} al ${fCorta.format(fin)}`,
        valor: Number(p.total),
        detalle,
        actual: hasta >= f && hasta <= fin,
      };
    }
    return {
      etiqueta: periodo === "7d" ? fDiaSemana.format(f).replace(".", "") : fCorta.format(f),
      etiquetaLarga: fLarga.format(f),
      valor: Number(p.total),
      detalle,
      actual: f.getTime() === hasta.getTime(),
    };
  });
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const { periodo: p } = await searchParams;
  const periodo: IdPeriodo = PERIODOS.some((x) => x.id === p) ? (p as IdPeriodo) : "7d";
  const infoPeriodo = PERIODOS.find((x) => x.id === periodo)!;

  const { supabase, negocio, esAdmin, sucursal, sucursales } = await obtenerContexto();
  const m = negocio.moneda;
  const fmt = (v: number) => dinero(v, m);

  const filtroSucursal = sucursal ? { sucursal_id: sucursal.id } : {};
  const [{ data, error }, recientes, productos, stocks] = await Promise.all([
    supabase.rpc("resumen_dashboard", { p_negocio_id: negocio.id, p_sucursal_id: sucursal?.id ?? null, p_periodo: periodo }),
    supabase
      .from("ventas")
      .select("id, total, fecha, estado, origen, creador:perfiles!ventas_creado_por_fkey(nombre)")
      .eq("negocio_id", negocio.id)
      .match(filtroSucursal)
      .order("fecha", { ascending: false })
      .limit(6),
    supabase.from("productos").select("id, nombre, stock, stock_minimo, unidad").eq("activo", true).eq("negocio_id", negocio.id),
    sucursal ? supabase.from("stock_sucursal").select("producto_id, stock").eq("sucursal_id", sucursal.id) : Promise.resolve({ data: null }),
  ]);

  if (error || !data) {
    return (
      <Tarjeta>
        <p className="text-sm text-peligro">No se pudo cargar el resumen.</p>
        <p className="mt-1 text-xs text-suave">
          {error?.message.includes("resumen_dashboard") ? "Falta ejecutar la migración 0005_dashboard.sql en Supabase." : error?.message}
        </p>
      </Tarjeta>
    );
  }

  const r = data as Resumen;
  const a = r.actual;
  const pr = r.previo;
  const ticket = a.ventas ? a.total / a.ventas : 0;
  const ticketPrevio = pr.ventas ? pr.total / pr.ventas : 0;
  const serie = armarSerie(r, periodo);
  const tituloSerie = r.agrupar === "hora" ? "Ventas por hora" : r.agrupar === "semana" ? "Ventas por semana" : "Ventas por día";

  const stockBajo = (productos.data ?? [])
    .map((x) => ({
      ...x,
      actual: stocks.data ? Number(stocks.data.find((s) => s.producto_id === x.id)?.stock ?? 0) : Number(x.stock),
    }))
    .filter((x) => x.actual <= Number(x.stock_minimo));

  return (
    <div className="space-y-6">
      {/* Filtro de periodo: una sola fila, arriba de todo lo que afecta */}
      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label="Periodo" className="flex flex-wrap gap-1 rounded-full bg-white p-1 ring-1 ring-black/5">
          {PERIODOS.map((x) => (
            <Link
              key={x.id}
              href={x.id === "7d" ? "/" : `/?periodo=${x.id}`}
              scroll={false}
              aria-current={x.id === periodo ? "true" : undefined}
              className={clsx(
                "rounded-full px-3.5 py-1.5 text-sm transition",
                x.id === periodo ? "bg-oscuro font-medium text-white" : "text-suave hover:bg-fondo hover:text-tinta",
              )}
            >
              {x.nombre}
            </Link>
          ))}
        </nav>
        <span className="text-xs text-suave">
          {sucursal ? (sucursales.length > 1 ? `Sucursal ${sucursal.nombre}` : "") : "Todas las sucursales"}
        </span>
      </div>

      {/* Indicadores */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <TarjetaKpi
          destacada
          etiqueta="Ventas"
          valor={cifra(a.total)}
          unidad={m}
          delta={variacion(a.total, pr.total)}
          comparadoCon={infoPeriodo.comparado}
        />
        {esAdmin ? (
          <TarjetaKpi
            etiqueta="Ganancia"
            valor={cifra(a.ganancia)}
            unidad={m}
            delta={variacion(a.ganancia, pr.ganancia)}
            comparadoCon={infoPeriodo.comparado}
            nota={a.ventas_con_costo < a.ventas ? "solo ventas con costo cargado" : undefined}
          />
        ) : null}
        <TarjetaKpi
          etiqueta="Cantidad de ventas"
          valor={String(a.ventas)}
          delta={variacion(a.ventas, pr.ventas)}
          comparadoCon={infoPeriodo.comparado}
        />
        <TarjetaKpi
          etiqueta="Ticket promedio"
          valor={cifra(ticket)}
          unidad={m}
          delta={a.ventas && pr.ventas ? variacion(ticket, ticketPrevio) : undefined}
          comparadoCon={infoPeriodo.comparado}
          nota={a.ventas ? undefined : "sin ventas en el periodo"}
        />
      </div>

      {/* Serie temporal */}
      <Tarjeta>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">{tituloSerie}</h2>
          <p className="text-sm text-suave">
            Total <b className="font-semibold text-tinta">{fmt(a.total)}</b>
          </p>
        </div>
        <GraficoColumnas datos={serie} moneda={m} titulo={tituloSerie} />
      </Tarjeta>

      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <Tarjeta>
          <h2 className="mb-4 font-semibold">Productos más vendidos</h2>
          <BarrasRanking
            formatoValor={fmt}
            filas={r.productos.map((x) => ({
              nombre: x.nombre,
              valor: Number(x.total),
              detalle: cantidad(Number(x.cantidad), x.unidad),
            }))}
          />
        </Tarjeta>

        <Tarjeta>
          <h2 className="mb-4 font-semibold">Ventas por categoría</h2>
          <BarrasRanking formatoValor={fmt} filas={r.categorias.map((x) => ({ nombre: x.nombre, valor: Number(x.total) }))} />
        </Tarjeta>

        <Tarjeta>
          <h2 className="mb-4 font-semibold">Ventas por vendedor</h2>
          <BarrasRanking
            formatoValor={fmt}
            filas={r.vendedores.map((x) => ({
              nombre: x.nombre,
              valor: Number(x.total),
              detalle: `${x.ventas} ${x.ventas === 1 ? "venta" : "ventas"}`,
            }))}
          />
        </Tarjeta>

        {!sucursal && sucursales.length > 1 ? (
          <Tarjeta>
            <h2 className="mb-4 font-semibold">Ventas por sucursal</h2>
            <BarrasRanking
              formatoValor={fmt}
              filas={r.sucursales.map((x) => ({
                nombre: x.nombre,
                valor: Number(x.total),
                detalle: `${x.ventas} ${x.ventas === 1 ? "venta" : "ventas"}`,
              }))}
            />
          </Tarjeta>
        ) : (
          <Tarjeta>
            <h2 className="mb-1 font-semibold">Cómo se registran las ventas</h2>
            <p className="mb-4 text-xs text-suave">Cantidad de ventas según desde dónde se cargaron</p>
            <BarraSegmentada
              partes={[
                { nombre: "Manual", valor: r.origen.manual },
                { nombre: "Asistente (chat)", valor: r.origen.chat },
                { nombre: "Asistente (voz)", valor: r.origen.voz },
              ]}
            />
          </Tarjeta>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px] [&>*]:min-w-0">
        <Tarjeta>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">Ventas recientes</h2>
            <Link href="/ventas" className="text-sm text-suave hover:text-tinta">
              Ver todas
            </Link>
          </div>
          {recientes.data?.length ? (
            <ul className="divide-y divide-linea">
              {recientes.data.map((v) => (
                <li key={v.id}>
                  <Link href={`/ventas/${v.id}`} className="flex items-center justify-between gap-3 py-3 hover:opacity-80">
                    <span className="min-w-0 truncate text-sm text-suave">
                      {fecha(v.fecha)} · {(v.creador as unknown as { nombre: string } | null)?.nombre ?? "—"}
                      {v.origen !== "manual" && <span className="ml-1.5 rounded-full bg-fondo px-1.5 py-0.5 text-[11px]">{v.origen}</span>}
                    </span>
                    <span className={clsx("shrink-0 tabular-nums", v.estado === "anulada" ? "text-suave line-through" : "font-medium")}>
                      +{fmt(Number(v.total))}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-suave">
              Aún no hay ventas. <Link href="/ventas/nueva" className="underline">Registrar la primera</Link>
            </p>
          )}
        </Tarjeta>

        <Tarjeta>
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <AlertTriangle className="size-4 text-miel-fuerte" aria-hidden /> Stock bajo
            {stockBajo.length > 0 && <span className="rounded-full bg-fondo px-2 text-xs font-normal">{stockBajo.length}</span>}
          </h2>
          {stockBajo.length ? (
            <ul className="space-y-2">
              {stockBajo.slice(0, 8).map((x) => (
                <li key={x.id}>
                  <Link href={`/productos/${x.id}`} className="flex items-center justify-between gap-3 rounded-xl bg-panel px-3 py-2 text-sm hover:bg-fondo">
                    <span className="truncate">{x.nombre}</span>
                    <span className="shrink-0 font-medium text-peligro">{cantidad(x.actual, x.unidad)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-suave">Todo en orden 👌</p>
          )}
        </Tarjeta>
      </div>
    </div>
  );
}
