import type { Metadata } from "next";
import { Suspense } from "react";
import { ChevronRight, LogOut } from "lucide-react";
import { obtenerSesion } from "@/lib/contexto";
import { ROLES } from "@/lib/tipos";
import { Cargando } from "@/components/ui";
import { cerrarSesion } from "../../(auth)/actions";
import { elegirNegocio } from "../actions";
import { FormCrearNegocio, FormUnirse } from "./formularios";

export const metadata: Metadata = { title: "Bienvenida" };

export default function BienvenidaPage() {
  return (
    <Suspense fallback={<Cargando filas={3} />}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const { nombre, negocios } = await obtenerSesion();
  const primerNombre = nombre.split(" ")[0];

  return (
    <>
      <div className="mb-8 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">
          {negocios.length ? `Hola, ${primerNombre}` : `¡Bienvenido, ${primerNombre}!`}
        </h1>
        <p className="mt-1 text-sm text-suave">
          {negocios.length ? "Elige un negocio, crea otro o únete con un código." : "Para empezar, crea tu negocio o únete al de alguien más."}
        </p>
      </div>

      {negocios.length > 0 && (
        <section className="mb-6 rounded-3xl bg-white p-5 ring-1 ring-black/5">
          <h2 className="mb-3 font-semibold">Tus negocios</h2>
          <ul className="space-y-2">
            {negocios.map((n) => (
              <li key={n.id}>
                <form action={elegirNegocio.bind(null, n.id)}>
                  <button className="flex w-full items-center justify-between rounded-2xl bg-panel px-4 py-3 text-left hover:bg-fondo">
                    <span>
                      <span className="block font-medium">{n.nombre}</span>
                      <span className="text-xs text-suave">{ROLES[n.rol].nombre}</span>
                    </span>
                    <ChevronRight className="size-4 text-suave" />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-3xl bg-white p-6 ring-1 ring-black/5">
          <h2 className="text-lg font-semibold">Crear un negocio</h2>
          <p className="mb-5 text-sm text-suave">Serás el dueño y podrás invitar a tu equipo.</p>
          <FormCrearNegocio />
        </section>
        <section className="rounded-3xl bg-oscuro p-6 text-white">
          <h2 className="text-lg font-semibold">Unirme a un negocio</h2>
          <p className="mb-5 text-sm text-white/60">
            Pide al dueño o administrador un código de invitación, o escanea su QR con la cámara del celular.
          </p>
          <FormUnirse />
        </section>
      </div>

      <form action={cerrarSesion} className="mt-8 text-center">
        <button className="inline-flex items-center gap-2 text-sm text-suave hover:text-tinta">
          <LogOut className="size-4" /> Cerrar sesión
        </button>
      </form>
    </>
  );
}
