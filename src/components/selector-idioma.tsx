"use client";

import { useTransition } from "react";
import clsx from "clsx";
import { Languages } from "lucide-react";
import { cambiarIdioma } from "@/i18n/acciones";
import { useI18n } from "@/i18n/cliente";
import { IDIOMAS, NOMBRES_IDIOMA } from "@/i18n/config";

/** Selector de idioma: guarda la cookie y vuelve a pedir la página ya traducida. */
export function SelectorIdioma({ oscuro, className }: { oscuro?: boolean; className?: string }) {
  const { idioma, t } = useI18n();
  const [pendiente, iniciar] = useTransition();

  return (
    <label
      className={clsx(
        "flex items-center gap-1.5 text-xs",
        oscuro ? "text-white/60" : "text-suave",
        pendiente && "opacity-60",
        className,
      )}
    >
      <Languages className="size-3.5 shrink-0" aria-hidden />
      <span className="sr-only">{t.comun.idioma}</span>
      <select
        value={idioma}
        disabled={pendiente}
        onChange={(e) => {
          const nuevo = e.target.value;
          iniciar(async () => {
            await cambiarIdioma(nuevo);
            // Cambia el layout raíz (/[lang]), así que se recarga la página entera.
            window.location.reload();
          });
        }}
        className={clsx(
          "cursor-pointer rounded-lg py-1 pr-1 text-xs outline-none",
          oscuro ? "bg-white/10 text-white [&>option]:text-tinta" : "bg-white ring-1 ring-linea",
        )}
      >
        {IDIOMAS.map((i) => (
          <option key={i} value={i}>
            {NOMBRES_IDIOMA[i]}
          </option>
        ))}
      </select>
    </label>
  );
}
