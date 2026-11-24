import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { obtenerSesion } from "@/lib/contexto";
import { ROLES, type Rol } from "@/lib/tipos";
import { Cargando } from "@/components/ui";
import { FormUnirse } from "../bienvenida/formularios";

export const metadata: Metadata = { title: "Unirse a un negocio" };

/** Destino del QR / enlace de invitación: /unirse?codigo=XXXXXXXX */
export default function UnirsePage({ searchParams }: PageProps<"/unirse">) {
  return (
    <div className="mx-auto max-w-sm">
      <Suspense fallback={<Cargando filas={2} />}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/unirse">["searchParams"] }) {
  const { codigo } = await searchParams;
  const cod = typeof codigo === "string" ? codigo.trim().toUpperCase() : "";
  const { supabase } = await obtenerSesion();

  const { data } = cod ? await supabase.rpc("ver_invitacion", { p_codigo: cod }) : { data: null };
  const inv = (data as { negocio_nombre: string; rol: Rol; valida: boolean; ya_miembro: boolean; sucursal_nombre: string | null }[] | null)?.[0];

  return (
    <div className="rounded-3xl bg-oscuro p-6 text-white">
      {!cod ? (
        <h1 className="mb-4 text-lg font-semibold">Unirme a un negocio</h1>
      ) : !inv ? (
        <p className="mb-4 rounded-xl bg-peligro/20 p-3 text-sm text-red-200">El código {cod} no existe.</p>
      ) : inv.ya_miembro ? (
        <div className="mb-2">
          <p className="text-lg font-semibold">Ya eres parte de {inv.negocio_nombre}</p>
          <Link href="/bienvenida" className="mt-4 inline-block text-sm text-miel underline">
            Ir a mis negocios
          </Link>
        </div>
      ) : !inv.valida ? (
        <p className="mb-4 rounded-xl bg-peligro/20 p-3 text-sm text-red-200">
          La invitación a {inv.negocio_nombre} expiró o ya fue usada. Pide un código nuevo.
        </p>
      ) : (
        <div className="mb-5">
          <p className="text-sm text-white/60">Te invitaron a</p>
          <p className="text-2xl font-semibold">{inv.negocio_nombre}</p>
          <p className="mt-1 text-sm text-white/60">
            como <span className="font-medium text-miel">{ROLES[inv.rol].nombre}</span>
            {inv.sucursal_nombre && <> en <span className="font-medium text-white">{inv.sucursal_nombre}</span></>} — {ROLES[inv.rol].descripcion.toLowerCase()}
          </p>
        </div>
      )}

      {!inv?.ya_miembro && <FormUnirse codigoInicial={inv?.valida ? cod : undefined} />}

      <Link href="/bienvenida" className="mt-5 block text-center text-sm text-white/60 hover:text-white">
        Volver
      </Link>
    </div>
  );
}
