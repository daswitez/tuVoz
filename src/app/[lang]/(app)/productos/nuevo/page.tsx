import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { obtenerContexto } from "@/lib/contexto";
import { obtenerI18n } from "@/i18n/servidor";
import { Cargando, Encabezado, Tarjeta } from "@/components/ui";
import { FormProducto } from "../form-producto";
import { crearProducto } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await obtenerI18n();
  return { title: t.productos.nuevo };
}

export default async function NuevoProductoPage({ searchParams }: PageProps<"/[lang]/productos/nuevo">) {
  const { t } = await obtenerI18n();
  return (
    <div className="max-w-4xl">
      <Encabezado titulo={t.productos.nuevo} />
      <Suspense fallback={<Cargando />}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/[lang]/productos/nuevo">["searchParams"] }) {
  const { creado } = await searchParams;
  const [{ supabase, negocio, esAdmin, sucursales, sucursal }, { t }] = await Promise.all([obtenerContexto(), obtenerI18n()]);
  if (!esAdmin) redirect("/productos");
  const { data: categorias } = await supabase.from("categorias").select("id, nombre").eq("negocio_id", negocio.id).order("nombre");

  return (
    <>
      {creado && <p className="mb-4 rounded-xl bg-salvia px-4 py-2.5 text-sm">{t.productos.creadoSiguiente}</p>}
      <Tarjeta>
        {/* key: fuerza un formulario limpio tras "Crear y agregar otro" */}
        <FormProducto
          key={String(creado ?? "")}
          accion={crearProducto}
          categorias={categorias ?? []}
          sucursales={sucursales}
          sucursalPorDefecto={sucursal?.id ?? sucursales[0]?.id}
        />
      </Tarjeta>
    </>
  );
}
