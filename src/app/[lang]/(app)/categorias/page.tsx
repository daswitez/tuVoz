import type { Metadata } from "next";
import { Suspense } from "react";
import { obtenerContexto } from "@/lib/contexto";
import { Cargando, Encabezado, Tarjeta, Vacio } from "@/components/ui";
import { FilaCategoria, FormNuevaCategoria } from "./formularios";

export const metadata: Metadata = { title: "Categorías" };

export default function CategoriasPage() {
  return (
    <div className="max-w-2xl">
      <Encabezado titulo="Categorías" subtitulo="Agrupa tus productos para encontrarlos y analizarlos mejor" />
      <Suspense fallback={<Cargando />}>
        <Lista />
      </Suspense>
    </div>
  );
}

async function Lista() {
  const { supabase, negocio, esAdmin } = await obtenerContexto();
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
          titulo="Todavía no hay categorías"
          texto={esAdmin ? "Crea la primera con el formulario de arriba." : "El dueño o un administrador puede crearlas."}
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
