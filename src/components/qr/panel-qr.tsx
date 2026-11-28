"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { X } from "lucide-react";

import type { QrProducto } from "@/lib/asistente/tipos";
import { useI18n } from "@/i18n/cliente";

/** Dibuja el QR a partir del código guardado (mismo contenido que la etiqueta original). */
export function ImagenQr({ codigo, className }: { codigo: string; className?: string }) {
  const { t } = useI18n();
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    import("qrcode")
      .then((QR) => QR.toDataURL(codigo, { margin: 2, width: 480, color: { dark: "#1c1c1c", light: "#ffffff" } }))
      .then((url) => vivo && setSrc(url))
      .catch(() => vivo && setSrc(null));
    return () => {
      vivo = false;
    };
  }, [codigo]);

  return (
    <div className={clsx("aspect-square overflow-hidden rounded-xl bg-white", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt={t.qr.imagenAlt} className="size-full" /> : <div className="size-full animate-pulse bg-fondo" />}
    </div>
  );
}

/**
 * QR de los productos de la venta en curso: queda a la vista (para que el cliente lo escanee)
 * hasta que el usuario lo cierre o pida otra cosa.
 */
export function PanelQr({ qrs, onCerrar, className }: { qrs: QrProducto[]; onCerrar: () => void; className?: string }) {
  const { t } = useI18n();
  if (!qrs.length) return null;
  return (
    <div className={clsx("rounded-2xl bg-white p-4 text-tinta ring-2 ring-miel", className)}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <p className="text-sm font-semibold">{qrs.length === 1 ? t.qr.qrDe(qrs[0].nombre) : t.qr.qrDeProductos}</p>
        <button onClick={onCerrar} aria-label={t.qr.cerrar} className="-m-1 grid size-8 shrink-0 place-items-center rounded-full hover:bg-fondo">
          <X className="size-4" />
        </button>
      </div>
      <div className={clsx("grid gap-3", qrs.length > 1 && "grid-cols-2")}>
        {qrs.map((q) => (
          <figure key={q.producto_id} className="mx-auto w-full max-w-[240px]">
            <ImagenQr codigo={q.codigo} className="ring-1 ring-black/5" />
            {qrs.length > 1 && <figcaption className="mt-1 truncate text-center text-xs text-suave">{q.nombre}</figcaption>}
          </figure>
        ))}
      </div>
    </div>
  );
}
