import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Package, Pencil } from "lucide-react";
import { obtenerContexto } from "@/lib/contexto";
import { obtenerI18n } from "@/i18n/servidor";
import { urlFoto } from "@/lib/supabase/env";
import { Cargando, Tarjeta } from "@/components/ui";
import { BotonDesactivar, FormStock, FormTraspaso, TarjetaQr } from "./acciones-producto";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await obtenerI18n();
  return { title: t.productos.producto };
}

export default async function ProductoPage({ params }: PageProps<"/[lang]/productos/[id]">) {
  const { t } = await obtenerI18n();
  return (
    <>
      <Link href="/productos" className="mb-4 inline-flex items-center gap-1 text-sm text-suave hover:text-tinta">
        <ArrowLeft className="size-4" /> {t.productos.titulo}
      </Link>
      <Suspense fallback={<Cargando />}>
        <Detalle params={params} />
      </Suspense>
    </>
  );
}

async function Detalle({ params }: { params: PageProps<"/[lang]/productos/[id]">["params"] }) {
  const { id } = await params;
  const [{ supabase, negocio, esAdmin, sucursales, sucursal }, { t, f }] = await Promise.all([obtenerContexto(), obtenerI18n()]);
  const TIPOS = t.productos.movimientos;
  let consultaMov = supabase
    .from("movimientos_inventario")
    .select("id, tipo, cantidad, stock_resultante, nota, fecha, venta_id, perfiles(nombre), sucursales(nombre)")
    .eq("producto_id", id)
    .order("fecha", { ascending: false })
    .limit(20);
  if (sucursal) consultaMov = consultaMov.eq("sucursal_id", sucursal.id);

  const [{ data: p }, { data: movimientos }, { data: stocks }] = await Promise.all([
    supabase
      .from("productos")
      .select("*, categorias(nombre, color)")
      .eq("id", id)
      .eq("negocio_id", negocio.id)
      .eq("activo", true)
      .maybeSingle(),
    consultaMov,
    supabase.from("stock_sucursal").select("sucursal_id, stock").eq("producto_id", id),
  ]);
  if (!p) notFound();

  const stockEn = (sucId: string) => Number(stocks?.find((s) => s.sucursal_id === sucId)?.stock ?? 0);
  const stockMostrado = sucursal ? stockEn(sucursal.id) : Number(p.stock);
  const porSucursal = sucursales.map((s) => ({ id: s.id, nombre: s.nombre, stock: stockEn(s.id) }));

  const m = negocio.moneda;
  const foto = urlFoto(p.foto_path);
  const categoria = p.categorias as { nombre: string; color: string | null } | null;
  const margen = p.precio_costo != null ? Number(p.precio_venta) - Number(p.precio_costo) : null;
  const bajo = stockMostrado <= Number(p.stock_minimo);

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_380px] [&>*]:min-w-0">
      <div className="space-y-6">
        <Tarjeta className="flex flex-col gap-5 sm:flex-row">
          <div className="grid aspect-square w-28 shrink-0 place-items-center overflow-hidden rounded-2xl bg-fondo sm:w-44">
            {foto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={foto} alt={p.nombre} className="size-full object-cover" />
            ) : (
              <Package className="size-10 text-suave" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">{p.nombre}</h1>
                {categoria && (
                  <span className="mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs" style={{ background: categoria.color ?? "#eee" }}>
                    {categoria.nombre}
                  </span>
                )}
              </div>
              {esAdmin && (
                <Link href={`/productos/${p.id}/editar`} className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-fondo px-4 py-2 text-sm hover:bg-linea">
                  <Pencil className="size-3.5" /> {t.comun.editar}
                </Link>
              )}
            </div>
            {p.descripcion && <p className="mt-3 text-sm text-suave">{p.descripcion}</p>}

            <dl className={`mt-5 grid grid-cols-2 gap-3 ${esAdmin ? "sm:grid-cols-4" : ""}`}>
              <Dato titulo={t.productos.precioVenta} valor={f.dinero(p.precio_venta, m)} />
              {esAdmin && (
                <>
                  <Dato titulo={t.productos.costo} valor={f.dinero(p.precio_costo, m)} />
                  <Dato titulo={t.productos.gananciaUnidad} valor={margen == null ? "—" : f.dinero(margen, m)} />
                </>
              )}
              <Dato
                titulo={sucursal ? (sucursales.length > 1 ? t.productos.stockEn(sucursal.nombre) : t.productos.stock) : t.productos.stockTotal}
                valor={f.cantidad(stockMostrado, p.unidad)}
                alerta={bajo}
              />
            </dl>
            {p.alias?.length > 0 && <p className="mt-4 text-xs text-suave">{t.productos.tambienSeLlama(p.alias.join(", "))}</p>}
          </div>
        </Tarjeta>

        <Tarjeta>
          <h2 className="mb-3 font-semibold">
            {t.productos.historial}{sucursal && sucursales.length > 1 ? ` · ${sucursal.nombre}` : ""}
          </h2>
          {movimientos?.length ? (
            <ul className="divide-y divide-linea text-sm">
              {movimientos.map((mv) => (
                <li key={mv.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {mv.venta_id ? <Link href={`/ventas/${mv.venta_id}`} className="underline-offset-2 hover:underline">{TIPOS[mv.tipo]}</Link> : TIPOS[mv.tipo]}
                    </p>
                    <p className="truncate text-xs text-suave">
                      {f.fecha(mv.fecha)} · {(mv.perfiles as unknown as { nombre: string } | null)?.nombre ?? "—"}
                      {!sucursal && ` · ${(mv.sucursales as unknown as { nombre: string } | null)?.nombre ?? ""}`}
                      {mv.nota ? ` · ${mv.nota}` : ""}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={Number(mv.cantidad) < 0 ? "text-peligro" : "text-salvia-fuerte"}>
                      {Number(mv.cantidad) > 0 ? "+" : ""}
                      {f.cantidad(mv.cantidad)}
                    </p>
                    <p className="text-xs text-suave">{t.productos.queda(f.cantidad(mv.stock_resultante))}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-suave">{t.productos.sinMovimientos}</p>
          )}
        </Tarjeta>
      </div>

      <div className="space-y-6">
        <Tarjeta>
          <h2 className="mb-3 font-semibold">{t.productos.etiquetaQr}</h2>
          <TarjetaQr id={p.id} tieneQr={Boolean(p.codigo_qr)} puedeEditar={esAdmin} />
        </Tarjeta>
        {sucursales.length > 1 && (
          <Tarjeta>
            <h2 className="mb-3 font-semibold">{t.productos.stockPorSucursal}</h2>
            <ul className="space-y-1.5 text-sm">
              {porSucursal.map((s) => (
                <li key={s.id} className="flex justify-between rounded-xl bg-panel px-3 py-2">
                  <span>{s.nombre}</span>
                  <span className={s.stock <= Number(p.stock_minimo) ? "font-medium text-peligro" : "font-medium"}>
                    {f.cantidad(s.stock, p.unidad)}
                  </span>
                </li>
              ))}
              <li className="flex justify-between px-3 pt-1 text-suave">
                <span>{t.comun.total}</span>
                <span>{f.cantidad(p.stock, p.unidad)}</span>
              </li>
            </ul>
          </Tarjeta>
        )}
        <Tarjeta>
          <h2 className="mb-3 font-semibold">{t.productos.actualizarStock}</h2>
          <FormStock
            id={p.id}
            unidad={p.unidad}
            puedeCorregir={esAdmin}
            sucursales={sucursales}
            sucursalPorDefecto={sucursal?.id ?? sucursales[0]?.id}
          />
        </Tarjeta>
        {esAdmin && sucursales.length > 1 && (
          <Tarjeta>
            <h2 className="mb-3 font-semibold">{t.productos.traspasarEntre}</h2>
            <FormTraspaso id={p.id} unidad={p.unidad} sucursales={porSucursal} origenPorDefecto={sucursal?.id} />
          </Tarjeta>
        )}
        {esAdmin && <BotonDesactivar id={p.id} nombre={p.nombre} />}
      </div>
    </div>
  );
}

function Dato({ titulo, valor, alerta }: { titulo: string; valor: string; alerta?: boolean }) {
  return (
    <div className="rounded-2xl bg-panel p-3">
      <dt className="text-xs text-suave">{titulo}</dt>
      <dd className={`mt-0.5 font-semibold ${alerta ? "text-peligro" : ""}`}>{valor}</dd>
    </div>
  );
}
