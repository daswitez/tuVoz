"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import clsx from "clsx";
import { LayoutDashboard, Package, Tags, Receipt, Plus, Users, MapPin } from "lucide-react";

export const ENLACES = [
  { href: "/", label: "Dashboard", icono: LayoutDashboard },
  { href: "/ventas", label: "Ventas", icono: Receipt },
  { href: "/productos", label: "Productos", icono: Package },
  { href: "/equipo", label: "Equipo", icono: Users },
  { href: "/sucursales", label: "Sucursales", icono: MapPin },
  { href: "/categorias", label: "Categorías", icono: Tags },
] as const;

function activo(ruta: string, href: string) {
  return href === "/" ? ruta === "/" : ruta === href || ruta.startsWith(href + "/");
}

function NavLateralBase({ ruta }: { ruta: string }) {
  return (
    <nav className="space-y-1">
      {ENLACES.map(({ href, label, icono: Icono }) => (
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
          {label}
        </Link>
      ))}
    </nav>
  );
}

/** Barra inferior para celular, con botón central de nueva venta (luego: micrófono del asistente). */
function NavInferiorBase({ ruta }: { ruta: string }) {
  const [a, b, c, d] = ENLACES;
  const item = ({ href, label, icono: Icono }: (typeof ENLACES)[number]) => (
    <Link
      key={href}
      href={href}
      className={clsx(
        "flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px]",
        activo(ruta, href) ? "font-medium text-tinta" : "text-suave",
      )}
    >
      <Icono className="size-5" />
      {label}
    </Link>
  );

  return (
    <nav className="fixed inset-x-3 bottom-3 z-30 flex items-center rounded-full bg-white/95 px-2 shadow-lg ring-1 ring-black/5 backdrop-blur lg:hidden">
      {item(a)}
      {item(b)}
      <Link
        href="/ventas/nueva"
        aria-label="Nueva venta"
        className="mx-1 grid size-12 shrink-0 place-items-center rounded-full bg-oscuro text-white shadow-md"
      >
        <Plus className="size-6" />
      </Link>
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
