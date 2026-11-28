import type { Metadata } from "next";
import { Suspense } from "react";
import { obtenerContexto } from "@/lib/contexto";
import { obtenerI18n } from "@/i18n/servidor";
import { Cargando, Encabezado, Tarjeta, Vacio } from "@/components/ui";
import { FilaCategoria, FormNuevaCategoria } from "./formularios";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await obtenerI18n();
  return { title: t.categorias.titulo };
}

export default async function CategoriasPage() {
  const { t } = await obtenerI18n();
  return (
    <div className="max-w-2xl">
      <Encabezado titulo={t.categorias.titulo} subtitulo={t.categorias.subtitulo} />
      <Suspense fallback={<Cargando />}>
        <Lista />
      </Suspense>
    </div>
  );
}

async function Lista() {
  const [{ supabase, negocio, esAdmin }, { t }] = await Promise.all([obtenerContexto(), obtenerI18n()]);
  const { data } = await supabase
    .from("categorias")
    .select("id, nombre, color, productos(count)")
    .eq("negocio_id", negocio.id)
    .eq("productos.activo", true)
    .order("nombre");

  return (
    <>
      {esAdmin && (
        <Tarjeta className="mb-6">
          <FormNuevaCategoria />
        </Tarjeta>
      )}
      {!data?.length ? (
        <Vacio
          titulo={t.categorias.vacio}
          texto={esAdmin ? t.categorias.vacioAdmin : t.categorias.vacioEmpleado}
        />
      ) : (
        <ul className="space-y-2">
          {data.map((c) => (
            <FilaCategoria
              key={c.id}
              categoria={{ id: c.id, nombre: c.nombre, color: c.color }}
              totalProductos={(c.productos as unknown as { count: number }[])[0]?.count ?? 0}
              editable={esAdmin}
            />
          ))}
        </ul>
      )}
    </>
  );
}
