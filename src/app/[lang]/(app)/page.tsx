import Link from "next/link";
import { Suspense } from "react";
import clsx from "clsx";
import { AlertTriangle, PackagePlus, ShoppingCart } from "lucide-react";
import { obtenerContexto } from "@/lib/contexto";
import { obtenerI18n } from "@/i18n/servidor";
import type { Diccionario } from "@/i18n/diccionarios";
import type { Formato } from "@/lib/formato";
import { Cargando, Encabezado, Tarjeta } from "@/components/ui";
import { GraficoColumnas, type PuntoColumna } from "@/components/graficos/columnas";
import { BarraSegmentada, BarrasRanking, TarjetaKpi } from "@/components/graficos/basicos";
import { variacion } from "@/components/graficos/variacion";
import { BuscarPorQr } from "@/components/qr/buscar-por-qr";

const PERIODOS = ["hoy", "7d", "30d", "mes", "90d"] as const;
type IdPeriodo = (typeof PERIODOS)[number];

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

export default async function DashboardPage({ searchParams }: PageProps<"/[lang]">) {
  const { t } = await obtenerI18n();
  return (
    <>
      <Encabezado titulo={t.inicio.titulo} subtitulo={t.inicio.subtitulo} />
      <Suspense fallback={<Cargando filas={5} />}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** "2026-11-24T14:00:00" (hora local del negocio, sin zona) → Date local sin conversiones. */
function fechaLocal(s: string) {
  const [d, hora = "00:00"] = s.split("T");
  const [a, m, dia] = d.split("-").map(Number);
  return new Date(a, m - 1, dia, Number(hora.slice(0, 2)));
}

function armarSerie(r: Resumen, periodo: IdPeriodo, t: Diccionario, f: Formato): PuntoColumna[] {
  const fCorta = f.fechaCon({ day: "numeric", month: "numeric" });
  const fDiaSemana = f.fechaCon({ weekday: "short", day: "numeric" });
  const fLarga = f.fechaCon({ weekday: "long", day: "numeric", month: "long" });
  const hasta = fechaLocal(r.hasta);

  return r.serie.map((p) => {
    const fecha = fechaLocal(p.inicio);
    const detalle = t.comun.ventas(p.ventas);
    if (r.agrupar === "hora") {
      const h = fecha.getHours();
      return {
        etiqueta: `${h}h`,
        etiquetaLarga: `${String(h).padStart(2, "0")}:00 – ${String(h).padStart(2, "0")}:59`,
        valor: Number(p.total),
        detalle,
        actual: h === r.hora_actual,
      };
    }
    if (r.agrupar === "semana") {
      const fin = new Date(fecha);
      fin.setDate(fin.getDate() + 6);
      return {
        etiqueta: fCorta.format(fecha),
        etiquetaLarga: t.inicio.serie.semanaDel(fCorta.format(fecha), fCorta.format(fin)),
        valor: Number(p.total),
        detalle,
        actual: hasta >= fecha && hasta <= fin,
      };
    }
    return {
      etiqueta: periodo === "7d" ? fDiaSemana.format(fecha).replace(".", "") : fCorta.format(fecha),
      etiquetaLarga: fLarga.format(fecha),
      valor: Number(p.total),
      detalle,
      actual: fecha.getTime() === hasta.getTime(),
    };
  });
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/[lang]">["searchParams"] }) {
  const { periodo: p } = await searchParams;
  const periodo: IdPeriodo = PERIODOS.includes(p as IdPeriodo) ? (p as IdPeriodo) : "7d";

  const [{ supabase, negocio, esAdmin, sucursal, sucursales }, { t, f }] = await Promise.all([obtenerContexto(), obtenerI18n()]);
  const infoPeriodo = t.inicio.periodos[periodo];
  const m = negocio.moneda;
  const fmt = (v: number) => f.dinero(v, m);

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
        <p className="text-sm text-peligro">{t.inicio.errorResumen}</p>
        <p className="mt-1 text-xs text-suave">
          {error?.message.includes("resumen_dashboard") ? t.inicio.faltaMigracion : error?.message}
        </p>
      </Tarjeta>
    );
  }

  const r = data as Resumen;
  const a = r.actual;
  const pr = r.previo;
  const ticket = a.ventas ? a.total / a.ventas : 0;
  const ticketPrevio = pr.ventas ? pr.total / pr.ventas : 0;
  const serie = armarSerie(r, periodo, t, f);
  const tituloSerie = r.agrupar === "hora" ? t.inicio.serie.hora : r.agrupar === "semana" ? t.inicio.serie.semana : t.inicio.serie.dia;
  const ahora =
    r.agrupar === "hora" ? t.inicio.serie.ahoraHora : r.agrupar === "semana" ? t.inicio.serie.ahoraSemana : t.inicio.serie.ahoraDia;

  const stockBajo = (productos.data ?? [])
    .map((x) => ({
      ...x,
      actual: stocks.data ? Number(stocks.data.find((s) => s.producto_id === x.id)?.stock ?? 0) : Number(x.stock),
    }))
    .filter((x) => x.actual <= Number(x.stock_minimo));

  const cambio = variacion(a.total, pr.total);

  return (
    <div className="space-y-6">
      {/* Accesos rápidos: lo que más se hace en el día */}
      <div className="flex flex-wrap items-start gap-2">
        <Link href="/ventas/nueva" className="inline-flex items-center gap-2 rounded-full bg-oscuro px-5 py-2.5 text-sm font-medium text-white">
          <ShoppingCart className="size-4" /> {t.inicio.registrarVenta}
        </Link>
        <BuscarPorQr texto={t.inicio.buscarConQr} />
        {esAdmin && (
          <Link href="/productos/nuevo" className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm ring-1 ring-linea hover:bg-fondo">
            <PackagePlus className="size-4" /> {t.inicio.agregarProducto}
          </Link>
        )}
      </div>

      {/* Filtro de periodo: una sola fila, arriba de todo lo que afecta */}
      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label={t.inicio.periodo} className="flex flex-wrap gap-1 rounded-full bg-white p-1 ring-1 ring-black/5">
          {PERIODOS.map((id) => (
            <Link
              key={id}
              href={id === "7d" ? "/" : `/?periodo=${id}`}
              scroll={false}
              aria-current={id === periodo ? "true" : undefined}
              className={clsx(
                "rounded-full px-3.5 py-1.5 text-sm transition",
                id === periodo ? "bg-oscuro font-medium text-white" : "text-suave hover:bg-fondo hover:text-tinta",
              )}
            >
              {t.inicio.periodos[id].nombre}
            </Link>
          ))}
        </nav>
        <span className="text-xs text-suave">
          {sucursal ? (sucursales.length > 1 ? t.inicio.sucursalX(sucursal.nombre) : "") : t.comun.todasLasSucursales}
        </span>
      </div>

      {/* Resumen en una frase, para entenderlo sin leer números sueltos */}
      <Tarjeta className="bg-miel/30">
        <p className="text-base leading-relaxed">
          {a.ventas ? (
            <>
              {infoPeriodo.frase} {t.inicio.vendiste} <b>{fmt(a.total)}</b> {t.inicio.en} <b>{t.comun.ventas(a.ventas)}</b>
              {cambio == null ? (
                ". "
              ) : Math.abs(cambio) < 0.5 ? (
                t.inicio.loMismoQue(infoPeriodo.comparado)
              ) : (
                <>
                  , <b>{t.inicio.masOMenos(Math.round(Math.abs(cambio)), cambio > 0)}</b> {t.inicio.que} {infoPeriodo.comparado}
                  {cambio > 0 ? " 🎉" : ""}.{" "}
                </>
              )}
            </>
          ) : (
            t.inicio.sinVentasPeriodo(infoPeriodo.frase)
          )}
          {stockBajo.length > 0 && t.inicio.porAcabarse(stockBajo.length)}
        </p>
      </Tarjeta>

      {/* Indicadores */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <TarjetaKpi
          destacada
          etiqueta={t.inicio.kpi.dinero}
          ayuda={t.inicio.kpi.dineroAyuda}
          valor={f.cifra(a.total)}
          unidad={m}
          delta={variacion(a.total, pr.total)}
          comparadoCon={infoPeriodo.comparado}
        />
        {esAdmin ? (
          <TarjetaKpi
            etiqueta={t.inicio.kpi.ganancia}
            ayuda={t.inicio.kpi.gananciaAyuda}
            valor={f.cifra(a.ganancia)}
            unidad={m}
            delta={variacion(a.ganancia, pr.ganancia)}
            comparadoCon={infoPeriodo.comparado}
            nota={a.ventas_con_costo < a.ventas ? t.inicio.kpi.gananciaNota : undefined}
          />
        ) : null}
        <TarjetaKpi
          etiqueta={t.inicio.kpi.ventas}
          ayuda={t.inicio.kpi.ventasAyuda}
          valor={String(a.ventas)}
          delta={variacion(a.ventas, pr.ventas)}
          comparadoCon={infoPeriodo.comparado}
        />
        <TarjetaKpi
          etiqueta={t.inicio.kpi.promedio}
          ayuda={t.inicio.kpi.promedioAyuda}
          valor={f.cifra(ticket)}
          unidad={m}
          delta={a.ventas && pr.ventas ? variacion(ticket, ticketPrevio) : undefined}
          comparadoCon={infoPeriodo.comparado}
          nota={a.ventas ? undefined : t.inicio.kpi.sinVentas}
        />
      </div>

      {/* Serie temporal */}
      <Tarjeta>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">{tituloSerie}</h2>
          <p className="text-sm text-suave">
            {t.comun.total} <b className="font-semibold text-tinta">{fmt(a.total)}</b>
          </p>
        </div>
        <p className="-mt-3 mb-4 text-xs text-suave">{t.inicio.serie.explicacion(ahora)}</p>
        <GraficoColumnas datos={serie} moneda={m} titulo={tituloSerie} />
      </Tarjeta>

      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <Tarjeta>
          <h2 className="font-semibold">{t.inicio.masVendido}</h2>
          <p className="mb-4 text-xs text-suave">{t.inicio.masVendidoAyuda}</p>
          <BarrasRanking
            moneda={m}
            filas={r.productos.map((x) => ({
              nombre: x.nombre,
              valor: Number(x.total),
              detalle: f.cantidad(Number(x.cantidad), x.unidad),
            }))}
          />
        </Tarjeta>

        <Tarjeta>
          <h2 className="font-semibold">{t.inicio.porCategoria}</h2>
          <p className="mb-4 text-xs text-suave">{t.inicio.porCategoriaAyuda}</p>
          <BarrasRanking moneda={m} filas={r.categorias.map((x) => ({ nombre: x.nombre, valor: Number(x.total) }))} />
        </Tarjeta>

        <Tarjeta>
          <h2 className="font-semibold">{t.inicio.porVendedor}</h2>
          <p className="mb-4 text-xs text-suave">{t.inicio.porVendedorAyuda}</p>
          <BarrasRanking
            moneda={m}
            filas={r.vendedores.map((x) => ({
              nombre: x.nombre,
              valor: Number(x.total),
              detalle: t.comun.ventas(x.ventas),
            }))}
          />
        </Tarjeta>

        {!sucursal && sucursales.length > 1 ? (
          <Tarjeta>
            <h2 className="font-semibold">{t.inicio.porSucursal}</h2>
            <p className="mb-4 text-xs text-suave">{t.inicio.porSucursalAyuda}</p>
            <BarrasRanking
              moneda={m}
              filas={r.sucursales.map((x) => ({
                nombre: x.nombre,
                valor: Number(x.total),
                detalle: t.comun.ventas(x.ventas),
              }))}
            />
          </Tarjeta>
        ) : (
          <Tarjeta>
            <h2 className="font-semibold">{t.inicio.porOrigen}</h2>
            <p className="mb-4 text-xs text-suave">{t.inicio.porOrigenAyuda}</p>
            <BarraSegmentada
              partes={[
                { nombre: t.inicio.origenManual, valor: r.origen.manual },
                { nombre: t.inicio.origenChat, valor: r.origen.chat },
                { nombre: t.inicio.origenVoz, valor: r.origen.voz },
              ]}
            />
          </Tarjeta>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px] [&>*]:min-w-0">
        <Tarjeta>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">{t.inicio.ultimasVentas}</h2>
            <Link href="/ventas" className="text-sm text-suave hover:text-tinta">
              {t.comun.verTodas}
            </Link>
          </div>
          {recientes.data?.length ? (
            <ul className="divide-y divide-linea">
              {recientes.data.map((v) => (
                <li key={v.id}>
                  <Link href={`/ventas/${v.id}`} className="flex items-center justify-between gap-3 py-3 hover:opacity-80">
                    <span className="min-w-0 truncate text-sm text-suave">
                      {f.fecha(v.fecha)} · {(v.creador as unknown as { nombre: string } | null)?.nombre ?? "—"}
                      {v.origen !== "manual" && (
                        <span className="ml-1.5 rounded-full bg-fondo px-1.5 py-0.5 text-[11px]">
                          {v.origen === "voz" ? t.inicio.porVoz : t.inicio.porChat}
                        </span>
                      )}
                      {v.estado === "anulada" && (
                        <span className="ml-1.5 rounded-full bg-peligro/10 px-1.5 py-0.5 text-[11px] text-peligro">{t.inicio.anulada}</span>
                      )}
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
              {t.inicio.aunNoHayVentas}{" "}
              <Link href="/ventas/nueva" className="underline">
                {t.inicio.registrarLaPrimera}
              </Link>
            </p>
          )}
        </Tarjeta>

        <Tarjeta>
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <AlertTriangle className="size-4 text-miel-fuerte" aria-hidden /> {t.inicio.seAcaba}
            {stockBajo.length > 0 && <span className="rounded-full bg-fondo px-2 text-xs font-normal">{stockBajo.length}</span>}
          </h2>
          <p className="-mt-3 mb-4 text-xs text-suave">{t.inicio.seAcabaAyuda}</p>
          {stockBajo.length ? (
            <ul className="space-y-2">
              {stockBajo.slice(0, 8).map((x) => (
                <li key={x.id}>
                  <Link href={`/productos/${x.id}`} className="flex items-center justify-between gap-3 rounded-xl bg-panel px-3 py-2 text-sm hover:bg-fondo">
                    <span className="truncate">{x.nombre}</span>
                    <span className="shrink-0 font-medium text-peligro">{t.inicio.quedan(f.cantidad(x.actual, x.unidad))}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-suave">{t.inicio.suficiente}</p>
          )}
        </Tarjeta>
      </div>
    </div>
  );
}
