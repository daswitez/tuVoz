"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { Camera, Images } from "lucide-react";
import { useI18n } from "@/i18n/cliente";

/**
 * Botón que deja elegir de dónde sacar la imagen: la cámara o la galería.
 * En el celular, un solo input con `capture` obliga a usar la cámara; por eso hay dos inputs.
 */
export function ElegirImagen({
  onArchivo,
  children,
  className,
  disabled,
  alinear = "izquierda",
}: {
  onArchivo: (archivo: File) => void;
  /** Contenido del botón que abre el menú. */
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  alinear?: "izquierda" | "centro";
}) {
  const { t } = useI18n();
  const [abierto, setAbierto] = useState(false);
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const caja = useRef<HTMLSpanElement>(null);

  // Cerrar el menú al tocar afuera
  useEffect(() => {
    if (!abierto) return;
    const cerrar = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("pointerdown", cerrar);
    return () => document.removeEventListener("pointerdown", cerrar);
  }, [abierto]);

  function alElegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    setAbierto(false);
    if (archivo) onArchivo(archivo);
  }

  const opcion = "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm text-tinta hover:bg-fondo";

  return (
    <span ref={caja} className="relative inline-flex">
      <button type="button" disabled={disabled} onClick={() => setAbierto((a) => !a)} aria-expanded={abierto} className={className}>
        {children}
      </button>
      {abierto && (
        <span
          role="menu"
          className={clsx(
            "absolute top-full z-20 mt-1.5 w-56 rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-black/10",
            alinear === "centro" ? "left-1/2 -translate-x-1/2" : "left-0",
          )}
        >
          <button type="button" role="menuitem" onClick={() => camara.current?.click()} className={opcion}>
            <Camera className="size-4" /> {t.qr.tomarFoto}
          </button>
          <button type="button" role="menuitem" onClick={() => galeria.current?.click()} className={opcion}>
            <Images className="size-4" /> {t.qr.galeria}
          </button>
        </span>
      )}
      <input ref={camara} type="file" accept="image/*" capture="environment" onChange={alElegir} className="hidden" />
      <input ref={galeria} type="file" accept="image/*" onChange={alElegir} className="hidden" />
    </span>
  );
}
