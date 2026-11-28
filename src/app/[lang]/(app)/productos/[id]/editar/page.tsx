import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { obtenerContexto } from "@/lib/contexto";
import { obtenerI18n } from "@/i18n/servidor";
import { urlFoto } from "@/lib/supabase/env";
import type { Producto } from "@/lib/tipos";
import { Cargando, Encabezado, Tarjeta } from "@/components/ui";
import { FormProducto } from "../../form-producto";
import { actualizarProducto } from "../../actions";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await obtenerI18n();
  return { title: t.productos.editar };
}

export default async function EditarProductoPage({ params }: PageProps<"/[lang]/productos/[id]/editar">) {
  const { t } = await obtenerI18n();
  return (
    <div className="max-w-4xl">
      <Encabezado titulo={t.productos.editar} />
      <Suspense fallback={<Cargando />}>
        <Contenido params={params} />
      </Suspense>
    </div>
  );
}

async function Contenido({ params }: { params: PageProps<"/[lang]/productos/[id]/editar">["params"] }) {
  const { id } = await params;
  const { supabase, negocio, esAdmin } = await obtenerContexto();
  if (!esAdmin) redirect("/productos");
  const [{ data: producto }, { data: categorias }] = await Promise.all([
    supabase.from("productos").select("*").eq("id", id).eq("activo", true).maybeSingle(),
    supabase.from("categorias").select("id, nombre").eq("negocio_id", negocio.id).order("nombre"),
  ]);
  if (!producto) notFound();

  return (
    <Tarjeta>
      <FormProducto
        accion={actualizarProducto.bind(null, id)}
        categorias={categorias ?? []}
        producto={producto as Producto}
        fotoUrl={urlFoto(producto.foto_path)}
      />
    </Tarjeta>
  );
}
