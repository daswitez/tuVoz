import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { obtenerContexto } from "@/lib/contexto";
import { cantidad, dinero, fecha } from "@/lib/formato";
import { Cargando, Tarjeta } from "@/components/ui";
import { BotonAnular } from "./boton-anular";

export const metadata: Metadata = { title: "Venta" };

const ORIGEN = { manual: "Manual", chat: "Asistente (chat)", voz: "Asistente (voz)" } as const;

export default function VentaPage({ params }: PageProps<"/ventas/[id]">) {
  return (
    <div className="max-w-2xl">
      <Link href="/ventas" className="mb-4 inline-flex items-center gap-1 text-sm text-suave hover:text-tinta">
        <ArrowLeft className="size-4" /> Ventas
      </Link>
      <Suspense fallback={<Cargando />}>
        <Detalle params={params} />
      </Suspense>
    </div>
  );
}

async function Detalle({ params }: { params: PageProps<"/ventas/[id]">["params"] }) {
  const { id } = await params;
  const { supabase, negocio, esAdmin, userId } = await obtenerContexto();
  const { data: v } = await supabase
    .from("ventas")
    .select("*, venta_items(*), creador:perfiles!ventas_creado_por_fkey(nombre), anulador:perfiles!ventas_anulada_por_fkey(nombre), sucursales(nombre)")
    .eq("id", id)
    .eq("negocio_id", negocio.id)
    .maybeSingle();
  if (!v) notFound();

  const creador = (v.creador as { nombre: string } | null)?.nombre ?? "—";
  const anulador = (v.anulador as { nombre: string } | null)?.nombre;
  // Misma regla que la función SQL anular_venta
  // eslint-disable-next-line react-hooks/purity -- se evalúa en el servidor por request
  const reciente = Date.now() - new Date(v.fecha).getTime() < 30 * 60 * 1000;
  const puedeAnular = esAdmin || (v.creado_por === userId && reciente);

  const m = negocio.moneda;
  const items = v.venta_items as {
    id: string;
    producto_id: string | null;
    nombre_producto: string;
    unidad: string;
    cantidad: number;
    precio_unitario: number;
    subtotal: number;
  }[];
  const anulada = v.estado === "anulada";
  const ganancia = Number(v.total) - Number(v.costo_total);

  return (
    <Tarjeta>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Venta</h1>
          <p className="text-sm text-suave">
            {fecha(v.fecha)} · {ORIGEN[v.origen as keyof typeof ORIGEN]} · {(v.sucursales as { nombre: string } | null)?.nombre}
          </p>
          <p className="text-sm text-suave">
            Registrada por <b className="font-medium text-tinta">{creador}</b>
          </p>
          {anulada && v.anulada_en && (
            <p className="text-sm text-peligro">
              Anulada por {anulador ?? "—"} el {fecha(v.anulada_en)}
            </p>
          )}
        </div>
        {anulada && <span className="rounded-full bg-peligro/10 px-3 py-1 text-sm text-peligro">Anulada</span>}
      </div>

      <ul className="divide-y divide-linea">
        {items.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-3 py-3 text-sm">
            <div>
              {i.producto_id ? (
                <Link href={`/productos/${i.producto_id}`} className="font-medium hover:underline">
                  {i.nombre_producto}
                </Link>
              ) : (
                <span className="font-medium">{i.nombre_producto}</span>
              )}
              <p className="text-xs text-suave">
                {cantidad(i.cantidad, i.unidad)} × {dinero(i.precio_unitario, m)}
              </p>
            </div>
            <span className="font-medium">{dinero(i.subtotal, m)}</span>
          </li>
        ))}
      </ul>

      <div className="mt-4 space-y-1 border-t border-linea pt-4 text-sm">
        <div className="flex justify-between text-base">
          <span>Total</span>
          <span className={`font-semibold ${anulada ? "line-through" : ""}`}>{dinero(v.total, m)}</span>
        </div>
        {!esAdmin ? null : v.costo_completo ? (
          <div className="flex justify-between text-suave">
            <span>Ganancia</span>
            <span>{dinero(ganancia, m)}</span>
          </div>
        ) : (
          <p className="text-xs text-suave">Ganancia no disponible: algún producto no tiene precio de costo.</p>
        )}
        {v.nota && <p className="pt-2 text-suave">Nota: {v.nota}</p>}
      </div>

      {!anulada && puedeAnular && (
        <div className="mt-6">
          <BotonAnular id={v.id} />
        </div>
      )}
    </Tarjeta>
  );
}
