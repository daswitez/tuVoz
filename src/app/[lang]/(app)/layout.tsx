import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeftRight, LogOut, Store, Plus } from "lucide-react";
import { ROLES } from "@/lib/tipos";
import { NavInferior, NavLateral } from "@/components/navegacion";
import { obtenerContexto } from "@/lib/contexto";
import { SelectorSucursal } from "@/components/selector-sucursal";
import { Asistente } from "@/components/asistente/asistente";
import { cerrarSesion } from "../(auth)/actions";

async function InfoNegocio() {
  const { negocio, nombre, rol, sucursales, sucursal, puedeVerTodas } = await obtenerContexto();
  return (
    <div className="mb-8 rounded-2xl bg-white/5 p-4">
      <p className="truncate font-medium text-white">{negocio.nombre}</p>
      <p className="mb-2 truncate text-xs text-white/60">
        {nombre} · {ROLES[rol].nombre}
      </p>
      <SelectorSucursal oscuro sucursales={sucursales} actual={sucursal?.id ?? null} puedeVerTodas={puedeVerTodas} />
      <Link href="/bienvenida" className="mt-2 inline-flex items-center gap-1 text-xs text-miel hover:underline">
        <ArrowLeftRight className="size-3" /> Cambiar o unirme a otro
      </Link>
    </div>
  );
}

async function NegocioMovil() {
  const { negocio, sucursales, sucursal, puedeVerTodas } = await obtenerContexto();
  return (
    <div className="min-w-0">
      <Link href="/bienvenida" className="flex min-w-0 items-center gap-1 font-semibold leading-tight">
        <span className="truncate">{negocio.nombre}</span>
        <ArrowLeftRight className="size-3.5 shrink-0 text-suave" />
      </Link>
      <SelectorSucursal sucursales={sucursales} actual={sucursal?.id ?? null} puedeVerTodas={puedeVerTodas} />
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:p-4">
      <div className="lg:flex lg:min-h-[calc(100dvh-2rem)] lg:overflow-hidden lg:rounded-[2rem] lg:bg-panel lg:shadow-sm">
        {/* Barra lateral (escritorio) */}
        <aside className="hidden w-64 shrink-0 flex-col bg-oscuro px-4 py-8 lg:flex">
          <div className="mb-8 flex items-center gap-2 px-4 text-white">
            <Store className="size-5" />
            <span className="text-lg font-semibold">Comerciantes</span>
          </div>
          <Suspense fallback={<div className="mb-8 h-[112px] rounded-2xl bg-white/5" />}>
            <InfoNegocio />
          </Suspense>
          <Link
            href="/ventas/nueva"
            className="mb-6 flex items-center justify-center gap-2 rounded-full bg-miel px-4 py-2.5 text-sm font-medium text-tinta hover:brightness-95"
          >
            <Plus className="size-4" /> Nueva venta
          </Link>
          <NavLateral />
          <form action={cerrarSesion} className="mt-auto">
            <button className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm text-white/70 hover:bg-white/5 hover:text-white">
              <LogOut className="size-4.5" /> Cerrar sesión
            </button>
          </form>
        </aside>

        {/* Encabezado (celular) */}
        <header className="flex items-center justify-between px-4 pt-5 lg:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <span className="grid size-8 place-items-center rounded-lg bg-oscuro text-white">
              <Store className="size-4" />
            </span>
            <Suspense fallback={<span className="font-semibold">Comerciantes</span>}>
              <NegocioMovil />
            </Suspense>
          </div>
          <form action={cerrarSesion}>
            <button aria-label="Cerrar sesión" className="grid size-9 place-items-center rounded-full bg-white ring-1 ring-black/5">
              <LogOut className="size-4" />
            </button>
          </form>
        </header>

        <main className="flex-1 overflow-y-auto px-4 pb-28 pt-5 lg:px-10 lg:pb-10 lg:pt-8">{children}</main>
      </div>
      <NavInferior />
      <Asistente />
    </div>
  );
}
