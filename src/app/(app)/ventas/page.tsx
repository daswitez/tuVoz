import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Mic, MessageSquare, Plus } from "lucide-react";
import { obtenerContexto } from "@/lib/contexto";
import { dinero, fecha } from "@/lib/formato";
import { Cargando, Encabezado, Vacio } from "@/components/ui";

export const metadata: Metadata = { title: "Ventas" };

export default function VentasPage() {
  return (
    <>
      <Encabezado
        titulo="Ventas"
        subtitulo="Últimas 100 ventas"
        accion={
          <Link href="/ventas/nueva" className="inline-flex items-center gap-2 rounded-full bg-oscuro px-5 py-2.5 text-sm font-medium text-white">
            <Plus className="size-4" /> Nueva venta
          </Link>
        }
      />
      <Suspense fallback={<Cargando filas={6} />}>
        <Lista />
      </Suspense>
    </>
  );
}

async function Lista() {
  const { supabase, negocio, sucursal } = await obtenerContexto();
  const { data: ventas } = await supabase
    .from("ventas")
    .select("id, fecha, total, origen, estado, venta_items(nombre_producto, cantidad), creador:perfiles!ventas_creado_por_fkey(nombre), sucursales(nombre)")
    .eq("negocio_id", negocio.id)
    .match(sucursal ? { sucursal_id: sucursal.id } : {})
    .order("fecha", { ascending: false })
    .limit(100);

  if (!ventas?.length) {
    return <Vacio titulo="Aún no hay ventas" accion={<Link href="/ventas/nueva" className="text-sm underline">Registrar la primera</Link>} />;
  }

  return (
    <ul className="space-y-2">
      {ventas.map((v) => {
        const items = v.venta_items as { nombre_producto: string; cantidad: number }[];
        const resumen = items.map((i) => `${Number(i.cantidad)}× ${i.nombre_producto}`).join(", ");
        const anulada = v.estado === "anulada";
        return (
          <li key={v.id}>
            <Link href={`/ventas/${v.id}`} className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 ring-1 ring-black/5 hover:shadow-md">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-fondo text-suave">
                {v.origen === "voz" ? <Mic className="size-4" /> : v.origen === "chat" ? <MessageSquare className="size-4" /> : <Plus className="size-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{resumen || "—"}</p>
                <p className="text-xs text-suave">
                  {fecha(v.fecha)} · {(v.creador as unknown as { nombre: string } | null)?.nombre ?? "—"}
                  {!sucursal && ` · ${(v.sucursales as unknown as { nombre: string } | null)?.nombre ?? ""}`}
                  {anulada && <span className="ml-2 rounded-full bg-peligro/10 px-2 py-0.5 text-peligro">Anulada</span>}
                </p>
              </div>
              <span className={anulada ? "text-suave line-through" : "font-semibold"}>{dinero(v.total, negocio.moneda)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
