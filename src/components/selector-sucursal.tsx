"use client";

import { useTransition } from "react";
import clsx from "clsx";
import { MapPin } from "lucide-react";
import { elegirSucursal } from "@/app/[lang]/(app)/sucursales/actions";
import { useI18n } from "@/i18n/cliente";

export function SelectorSucursal({
  sucursales,
  actual,
  puedeVerTodas,
  oscuro,
}: {
  sucursales: { id: string; nombre: string }[];
  actual: string | null;
  puedeVerTodas: boolean;
  oscuro?: boolean;
}) {
  const { t } = useI18n();
  const [pendiente, iniciar] = useTransition();

  if (sucursales.length <= 1 && !puedeVerTodas) {
    return (
      <p className={clsx("flex items-center gap-1.5 text-xs", oscuro ? "text-white/60" : "text-suave")}>
        <MapPin className="size-3.5" /> {sucursales[0]?.nombre ?? t.comun.sinSucursal}
      </p>
    );
  }

  return (
    <label className={clsx("flex items-center gap-1.5 text-xs", oscuro ? "text-white/60" : "text-suave", pendiente && "opacity-60")}>
      <MapPin className="size-3.5 shrink-0" />
      <span className="sr-only">{t.comun.sucursal}</span>
      <select
        value={actual ?? "todas"}
        disabled={pendiente}
        onChange={(e) => iniciar(() => elegirSucursal(e.target.value))}
        className={clsx(
          "min-w-0 flex-1 cursor-pointer truncate rounded-lg py-1 pr-1 text-xs outline-none",
          oscuro ? "bg-white/10 text-white [&>option]:text-tinta" : "bg-white ring-1 ring-linea",
        )}
      >
        {puedeVerTodas && <option value="todas">{t.comun.todasLasSucursales}</option>}
        {sucursales.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nombre}
          </option>
        ))}
      </select>
    </label>
  );
}
