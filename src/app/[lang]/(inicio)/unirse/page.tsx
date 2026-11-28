import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { obtenerSesion } from "@/lib/contexto";
import { obtenerI18n } from "@/i18n/servidor";
import type { Rol } from "@/lib/tipos";
import { Cargando } from "@/components/ui";
import { FormUnirse } from "../bienvenida/formularios";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await obtenerI18n();
  return { title: t.bienvenida.unirseTitulo };
}

/** Destino del QR / enlace de invitación: /unirse?codigo=XXXXXXXX */
export default function UnirsePage({ searchParams }: PageProps<"/[lang]/unirse">) {
  return (
    <div className="mx-auto max-w-sm">
      <Suspense fallback={<Cargando filas={2} />}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/[lang]/unirse">["searchParams"] }) {
  const { codigo } = await searchParams;
  const cod = typeof codigo === "string" ? codigo.trim().toUpperCase().slice(0, 16) : "";
  const [{ supabase }, { t }] = await Promise.all([obtenerSesion(), obtenerI18n()]);

  const { data } = cod ? await supabase.rpc("ver_invitacion", { p_codigo: cod }) : { data: null };
  const inv = (data as { negocio_nombre: string; rol: Rol; valida: boolean; ya_miembro: boolean; sucursal_nombre: string | null }[] | null)?.[0];

  return (
    <div className="rounded-3xl bg-oscuro p-6 text-white">
      {!cod ? (
        <h1 className="mb-4 text-lg font-semibold">{t.bienvenida.unirme}</h1>
      ) : !inv ? (
        <p className="mb-4 rounded-xl bg-peligro/20 p-3 text-sm text-red-200">{t.bienvenida.codigoNoExiste(cod)}</p>
      ) : inv.ya_miembro ? (
        <div className="mb-2">
          <p className="text-lg font-semibold">{t.bienvenida.yaEresParte(inv.negocio_nombre)}</p>
          <Link href="/bienvenida" className="mt-4 inline-block text-sm text-miel underline">
            {t.bienvenida.irAMisNegocios}
          </Link>
        </div>
      ) : !inv.valida ? (
        <p className="mb-4 rounded-xl bg-peligro/20 p-3 text-sm text-red-200">{t.bienvenida.expiro(inv.negocio_nombre)}</p>
      ) : (
        <div className="mb-5">
          <p className="text-sm text-white/60">{t.bienvenida.teInvitaron}</p>
          <p className="text-2xl font-semibold">{inv.negocio_nombre}</p>
          <p className="mt-1 text-sm text-white/60">
            {t.bienvenida.como} <span className="font-medium text-miel">{t.roles[inv.rol].nombre}</span>
            {inv.sucursal_nombre && (
              <>
                {" "}
                {t.bienvenida.en} <span className="font-medium text-white">{inv.sucursal_nombre}</span>
              </>
            )}{" "}
            — {t.roles[inv.rol].descripcion.toLowerCase()}
          </p>
        </div>
      )}

      {!inv?.ya_miembro && <FormUnirse codigoInicial={inv?.valida ? cod : undefined} />}

      <Link href="/bienvenida" className="mt-5 block text-center text-sm text-white/60 hover:text-white">
        {t.comun.volver}
      </Link>
    </div>
  );
}
