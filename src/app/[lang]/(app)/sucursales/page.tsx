import type { Metadata } from "next";
import { Suspense } from "react";
import { obtenerContexto } from "@/lib/contexto";
import { Cargando, Encabezado, Tarjeta } from "@/components/ui";
import { FilaSucursal, FormNuevaSucursal } from "./componentes";

export const metadata: Metadata = { title: "Sucursales" };

export default function SucursalesPage() {
  return (
    <div className="max-w-3xl">
      <Encabezado
        titulo="Sucursales"
        subtitulo="Cada sucursal tiene su propio stock y sus ventas. Los productos y precios son comunes a todas."
      />
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

async function Contenido() {
  const { supabase, negocio, esAdmin, sucursales } = await obtenerContexto();
  const { data: miembros } = await supabase.from("miembros").select("sucursal_id").eq("negocio_id", negocio.id);

  const asignados = (id: string) => (miembros ?? []).filter((m) => m.sucursal_id === id).length;

  return (
    <div className="space-y-6">
      {esAdmin && (
        <Tarjeta>
          <h2 className="mb-3 font-semibold">Nueva sucursal</h2>
          <FormNuevaSucursal />
        </Tarjeta>
      )}
      <ul className="space-y-2">
        {sucursales.map((s) => (
          <FilaSucursal key={s.id} sucursal={s} asignados={asignados(s.id)} editable={esAdmin} unica={sucursales.length === 1} />
        ))}
      </ul>
      <p className="text-xs text-suave">
        Para que un empleado trabaje solo en una sucursal, asígnasela en <b>Equipo</b> o al generar su invitación.
      </p>
    </div>
  );
}
