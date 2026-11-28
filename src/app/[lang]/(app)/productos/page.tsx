import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Package, Plus, Search, Tags } from "lucide-react";
import { obtenerContexto } from "@/lib/contexto";
import { obtenerI18n } from "@/i18n/servidor";
import { urlFoto } from "@/lib/supabase/env";
import { Cargando, Encabezado, Vacio } from "@/components/ui";
import { BuscarPorQr } from "@/components/qr/buscar-por-qr";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await obtenerI18n();
  return { title: t.productos.titulo };
}

export default async function ProductosPage({ searchParams }: PageProps<"/[lang]/productos">) {
  const { t } = await obtenerI18n();
  return (
    <>
      <Encabezado
        titulo={t.productos.titulo}
        subtitulo={t.productos.subtitulo}
        accion={
          <div className="flex flex-wrap items-start gap-2">
            <BuscarPorQr texto={t.qr.buscarConQr} />
            <Link href="/categorias" className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm ring-1 ring-linea">
              <Tags className="size-4" /> {t.nav.categorias}
            </Link>
            <Suspense>
              <BotonNuevo />
            </Suspense>
          </div>
        }
      />
      <Suspense fallback={<Cargando filas={6} />}>
        <Lista searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function BotonNuevo() {
  const [{ esAdmin }, { t }] = await Promise.all([obtenerContexto(), obtenerI18n()]);
  if (!esAdmin) return null;
  return (
    <Link href="/productos/nuevo" className="inline-flex items-center gap-2 rounded-full bg-oscuro px-5 py-2.5 text-sm font-medium text-white">
      <Plus className="size-4" /> {t.productos.nuevo}
    </Link>
  );
}

async function Lista({ searchParams }: { searchParams: PageProps<"/[lang]/productos">["searchParams"] }) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const cat = typeof params.cat === "string" ? params.cat : "";
  const qr = typeof params.qr === "string" ? params.qr.trim() : "";
  const [{ supabase, negocio, esAdmin, sucursal }, { t, f }] = await Promise.all([obtenerContexto(), obtenerI18n()]);

  // Búsqueda por etiqueta QR: si un producto la tiene, se abre directo su ficha.
  if (qr) {
    const { data: encontrado } = await supabase
      .from("productos")
      .select("id")
      .eq("negocio_id", negocio.id)
      .eq("activo", true)
      .eq("codigo_qr", qr)
      .maybeSingle();
    if (encontrado) redirect(`/productos/${encontrado.id}`);
    return (
      <Vacio
        titulo={t.productos.qrNoEncontrado}
        texto={t.productos.qrNoEncontradoTexto}
        accion={
          <div className="flex flex-wrap justify-center gap-2">
            <BuscarPorQr texto={t.productos.escanearOtro} />
            <Link href="/productos" className="inline-flex items-center gap-2 rounded-full bg-oscuro px-4 py-2.5 text-sm text-white">
              {t.productos.verTodos}
            </Link>
          </div>
        }
      />
    );
  }

  let consulta = supabase
    .from("productos")
    .select("id, nombre, unidad, precio_venta, precio_costo, stock, stock_minimo, foto_path, categorias(nombre, color)")
    .eq("activo", true)
    .eq("negocio_id", negocio.id)
    .order("nombre");
  if (q) consulta = consulta.ilike("nombre", `%${q.replace(/[%_]/g, "")}%`);
  if (cat === "sin") consulta = consulta.is("categoria_id", null);
  else if (cat) consulta = consulta.eq("categoria_id", cat);

  const [{ data: productos }, { data: categorias }, { data: stocks }] = await Promise.all([
    consulta,
    supabase.from("categorias").select("id, nombre").eq("negocio_id", negocio.id).order("nombre"),
    sucursal
      ? supabase.from("stock_sucursal").select("producto_id, stock").eq("sucursal_id", sucursal.id)
      : Promise.resolve({ data: null }),
  ]);
  // Con una sucursal elegida se muestra su stock; en "Todas", el total.
  const stockDe = (p: { id: string; stock: number }) =>
    stocks ? Number(stocks.find((s) => s.producto_id === p.id)?.stock ?? 0) : Number(p.stock);

  return (
    <>
      <form className="mb-5 flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-suave" />
          <input
            name="q"
            defaultValue={q}
            placeholder={t.productos.buscar}
            className="w-full rounded-full border border-linea bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-oscuro"
          />
        </div>
        <select name="cat" defaultValue={cat} className="rounded-full border border-linea bg-white px-4 py-2.5 text-sm">
          <option value="">{t.productos.todasCategorias}</option>
          <option value="sin">{t.comun.sinCategoria}</option>
          {categorias?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
        <button className="rounded-full bg-white px-5 py-2.5 text-sm ring-1 ring-linea">{t.productos.filtrar}</button>
      </form>

      {!productos?.length ? (
        <Vacio
          titulo={q || cat ? t.productos.sinFiltro : t.productos.aunNoTienes}
          texto={q || cat ? undefined : t.productos.cargaElPrimero}
          accion={!q && !cat && esAdmin && <Link href="/productos/nuevo" className="text-sm underline">{t.productos.crearProducto}</Link>}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {productos.map((p) => {
            const categoria = p.categorias as unknown as { nombre: string; color: string | null } | null;
            const foto = urlFoto(p.foto_path);
            const bajo = stockDe(p) <= Number(p.stock_minimo);
            return (
              <li key={p.id}>
                <Link href={`/productos/${p.id}`} className="flex gap-3 rounded-2xl bg-white p-3 ring-1 ring-black/5 transition hover:shadow-md">
                  <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-fondo">
                    {foto ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={foto} alt="" className="size-full object-cover" loading="lazy" />
                    ) : (
                      <Package className="size-6 text-suave" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.nombre}</p>
                    {categoria && (
                      <span className="mt-0.5 inline-block rounded-full px-2 py-0.5 text-[11px]" style={{ background: categoria.color ?? "#eee" }}>
                        {categoria.nombre}
                      </span>
                    )}
                    <div className="mt-1 flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-semibold">{f.dinero(p.precio_venta, negocio.moneda)}</span>
                      <span className={bajo ? "font-medium text-peligro" : "text-suave"}>{t.productos.stockX(f.cantidad(stockDe(p), p.unidad))}</span>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
