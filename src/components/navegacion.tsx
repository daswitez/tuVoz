"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import clsx from "clsx";
import { House, Package, Tags, Receipt, Sparkles, Users, MapPin } from "lucide-react";
import { useI18n } from "@/i18n/cliente";
import { EVENTO_ABRIR } from "./asistente/asistente";

export const ENLACES = [
  { href: "/", clave: "inicio", icono: House },
  { href: "/ventas", clave: "ventas", icono: Receipt },
  { href: "/productos", clave: "productos", icono: Package },
  { href: "/equipo", clave: "equipo", icono: Users },
  { href: "/sucursales", clave: "sucursales", icono: MapPin },
  { href: "/categorias", clave: "categorias", icono: Tags },
] as const;

function activo(ruta: string, href: string) {
  return href === "/" ? ruta === "/" : ruta === href || ruta.startsWith(href + "/");
}

function NavLateralBase({ ruta }: { ruta: string }) {
  const { t } = useI18n();
  return (
    <nav className="space-y-1">
      {ENLACES.map(({ href, clave, icono: Icono }) => (
        <Link
          key={href}
          href={href}
          className={clsx(
            "relative flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm transition",
            activo(ruta, href) ? "bg-white/10 font-medium text-miel" : "text-white/70 hover:bg-white/5 hover:text-white",
          )}
        >
          {activo(ruta, href) && <span className="absolute -left-4 h-6 w-1 rounded-r bg-miel" />}
          <Icono className="size-4.5" />
          {t.nav[clave]}
        </Link>
      ))}
    </nav>
  );
}

/** Barra inferior para celular, con botón central que abre el asistente. */
function NavInferiorBase({ ruta }: { ruta: string }) {
  const { t } = useI18n();
  const [a, b, c, d] = ENLACES;
  const item = ({ href, clave, icono: Icono }: (typeof ENLACES)[number]) => (
    <Link
      key={href}
      href={href}
      className={clsx(
        "flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px]",
        activo(ruta, href) ? "font-medium text-tinta" : "text-suave",
      )}
    >
      <Icono className="size-5" />
      {t.nav[clave]}
    </Link>
  );

  return (
    <nav className="fixed inset-x-3 bottom-3 z-30 flex items-center rounded-full bg-white/95 px-2 shadow-lg ring-1 ring-black/5 backdrop-blur lg:hidden">
      {item(a)}
      {item(b)}
      <button
        onClick={() => window.dispatchEvent(new Event(EVENTO_ABRIR))}
        aria-label={t.nav.abrirAsistente}
        className="mx-1 grid size-12 shrink-0 place-items-center rounded-full bg-oscuro text-miel shadow-md"
      >
        <Sparkles className="size-6" />
      </button>
      {item(c)}
      {item(d)}
    </nav>
  );
}

// usePathname es dato de runtime: con Cache Components debe ir dentro de <Suspense>.
function NavLateralConRuta() {
  return <NavLateralBase ruta={usePathname()} />;
}
function NavInferiorConRuta() {
  return <NavInferiorBase ruta={usePathname()} />;
}

export function NavLateral() {
  return (
    <Suspense fallback={<NavLateralBase ruta="" />}>
      <NavLateralConRuta />
    </Suspense>
  );
}

export function NavInferior() {
  return (
    <Suspense fallback={<NavInferiorBase ruta="" />}>
      <NavInferiorConRuta />
    </Suspense>
  );
}
