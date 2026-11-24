import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle, Package, TrendingUp, Wallet } from "lucide-react";
import { obtenerContexto } from "@/lib/contexto";
import { cantidad, dinero, fecha } from "@/lib/formato";
import { Cargando, Encabezado, Tarjeta, Vacio } from "@/components/ui";

export default function DashboardPage() {
  return (
    <>
      <Encabezado titulo="Dashboard" subtitulo="Resumen de tu negocio (según la sucursal elegida)" />
      <Suspense fallback={<Cargando filas={5} />}>
        <Resumen />
      </Suspense>
    </>
  );
}

async function Resumen() {
  const { supabase, negocio, esAdmin, sucursal } = await obtenerContexto();
  const ahora = new Date();
  const inicioDia = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()).toISOString();
  const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1).toISOString();
  // Con una sucursal elegida, todo el resumen es de esa sucursal; si no, del negocio entero.
  const filtroSucursal = sucursal ? { sucursal_id: sucursal.id } : {};

  const [ventasMes, productosRes, recientes, stocks] = await Promise.all([
    supabase
      .from("ventas")
      .select("total, costo_total, costo_completo, fecha")
      .eq("negocio_id", negocio.id)
      .match(filtroSucursal)
      .eq("estado", "completada")
      .gte("fecha", inicioMes),
    supabase.from("productos").select("id, nombre, stock, stock_minimo, unidad").eq("activo", true).eq("negocio_id", negocio.id),
    supabase
      .from("ventas")
      .select("id, total, fecha, origen, estado, creador:perfiles!ventas_creado_por_fkey(nombre)")
      .eq("negocio_id", negocio.id)
      .match(filtroSucursal)
      .order("fecha", { ascending: false })
      .limit(6),
    sucursal
      ? supabase.from("stock_sucursal").select("producto_id, stock").eq("sucursal_id", sucursal.id)
      : Promise.resolve({ data: null }),
  ]);
  const productos = {
    data: (productosRes.data ?? []).map((p) => ({
      ...p,
      stock: stocks.data ? Number(stocks.data.find((s) => s.producto_id === p.id)?.stock ?? 0) : Number(p.stock),
    })),
  };

  const mes = ventasMes.data ?? [];
  const hoy = mes.filter((v) => v.fecha >= inicioDia);
  const totalMes = mes.reduce((s, v) => s + Number(v.total), 0);
  const totalHoy = hoy.reduce((s, v) => s + Number(v.total), 0);
  const conCosto = mes.filter((v) => v.costo_completo);
  const gananciaMes = conCosto.reduce((s, v) => s + Number(v.total) - Number(v.costo_total), 0);
  const stockBajo = (productos.data ?? []).filter((p) => Number(p.stock) <= Number(p.stock_minimo));
  const m = negocio.moneda;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi color="bg-salvia" icono={<Wallet className="size-4" />} titulo="Ventas de hoy" valor={dinero(totalHoy, m)} pie={`${hoy.length} ventas`} />
        <Kpi color="bg-miel" icono={<TrendingUp className="size-4" />} titulo="Ventas del mes" valor={dinero(totalMes, m)} pie={`${mes.length} ventas`} />
        {esAdmin && <Kpi
          color="bg-lavanda"
          icono={<TrendingUp className="size-4" />}
          titulo="Ganancia del mes"
          valor={dinero(gananciaMes, m)}
          pie={conCosto.length < mes.length ? "Solo ventas con costo cargado" : "Ventas − costo"}
        />}
        <Kpi color="bg-white" icono={<Package className="size-4" />} titulo="Productos" valor={String(productos.data?.length ?? 0)} pie={`${stockBajo.length} con stock bajo`} />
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
                  <Link href={`/ventas/${v.id}`} className="flex items-center justify-between py-3 hover:opacity-80">
                    <span className="text-sm text-suave">{fecha(v.fecha)} · {(v.creador as unknown as { nombre: string } | null)?.nombre ?? "—"}</span>
                    <span className={v.estado === "anulada" ? "text-suave line-through" : "font-medium"}>
                      +{dinero(v.total, m)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Vacio titulo="Aún no hay ventas" accion={<Link href="/ventas/nueva" className="text-sm underline">Registrar la primera</Link>} />
          )}
        </Tarjeta>

        <Tarjeta>
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <AlertTriangle className="size-4 text-miel-fuerte" /> Stock bajo
          </h2>
          {stockBajo.length ? (
            <ul className="space-y-2">
              {stockBajo.slice(0, 8).map((p) => (
                <li key={p.id}>
                  <Link href={`/productos/${p.id}`} className="flex items-center justify-between rounded-xl bg-panel px-3 py-2 text-sm hover:bg-fondo">
                    <span className="truncate">{p.nombre}</span>
                    <span className="shrink-0 font-medium text-peligro">{cantidad(p.stock, p.unidad)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-suave">Todo en orden 👌</p>
          )}
        </Tarjeta>
      </div>
      <p className="text-xs text-suave">Gráficos y métricas completas llegan en la Fase 2.</p>
    </div>
  );
}

function Kpi({ color, icono, titulo, valor, pie }: { color: string; icono: React.ReactNode; titulo: string; valor: string; pie: string }) {
  return (
    <div className={`rounded-3xl p-5 ring-1 ring-black/5 ${color}`}>
      <p className="flex items-center gap-2 text-sm">
        <span className="grid size-7 place-items-center rounded-lg bg-black/10">{icono}</span>
        {titulo}
      </p>
      <p className="mt-3 text-3xl font-semibold tracking-tight">{valor}</p>
      <p className="mt-1 text-xs text-black/55">{pie}</p>
    </div>
  );
}
