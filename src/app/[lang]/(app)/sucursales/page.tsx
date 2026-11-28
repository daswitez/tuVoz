import type { Metadata } from "next";
import { Suspense } from "react";
import { obtenerContexto } from "@/lib/contexto";
import { obtenerI18n } from "@/i18n/servidor";
import { Cargando, Encabezado, Tarjeta } from "@/components/ui";
import { FilaSucursal, FormNuevaSucursal } from "./componentes";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await obtenerI18n();
  return { title: t.sucursales.titulo };
}

export default async function SucursalesPage() {
  const { t } = await obtenerI18n();
  return (
    <div className="max-w-3xl">
      <Encabezado titulo={t.sucursales.titulo} subtitulo={t.sucursales.subtitulo} />
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

async function Contenido() {
  const [{ supabase, negocio, esAdmin, sucursales }, { t }] = await Promise.all([obtenerContexto(), obtenerI18n()]);
  const { data: miembros } = await supabase.from("miembros").select("sucursal_id").eq("negocio_id", negocio.id);

  const asignados = (id: string) => (miembros ?? []).filter((m) => m.sucursal_id === id).length;

  return (
    <div className="space-y-6">
      {esAdmin && (
        <Tarjeta>
          <h2 className="mb-3 font-semibold">{t.sucursales.nueva}</h2>
          <FormNuevaSucursal />
        </Tarjeta>
      )}
      <ul className="space-y-2">
        {sucursales.map((s) => (
          <FilaSucursal key={s.id} sucursal={s} asignados={asignados(s.id)} editable={esAdmin} unica={sucursales.length === 1} />
        ))}
      </ul>
      <p className="text-xs text-suave">
        {t.sucursales.ayudaEmpleado} <b>{t.nav.equipo}</b> {t.sucursales.ayudaEmpleadoFin}
      </p>
    </div>
  );
}
