"use client";

import { useState } from "react";
import clsx from "clsx";
import { Loader2, QrCode } from "lucide-react";
import { ElegirImagen } from "@/components/elegir-imagen";
import { useI18n } from "@/i18n/cliente";

/** Lee el texto de un QR dentro de una foto o imagen. Devuelve null si no encuentra ninguno. */
export async function leerQrDeImagen(archivo: File): Promise<string | null> {
  const bitmap = await createImageBitmap(archivo);
  const { default: jsQR } = await import("jsqr");

  // Fotos de celular son enormes: se prueba en varios tamaños (un QR chico se ve mejor en grande).
  for (const maxLado of [900, 1600, 500]) {
    const escala = Math.min(1, maxLado / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const r = jsQR(img.data, img.width, img.height, { inversionAttempts: "attemptBoth" });
    if (r?.data.trim()) return r.data.trim();
  }
  return null;
}

/**
 * Botón para leer una etiqueta QR: deja elegir entre sacar la foto o tomarla de la galería,
 * y entrega el contenido del QR.
 */
export function BotonLeerQr({
  onCodigo,
  texto,
  className,
  oscuro,
}: {
  onCodigo: (codigo: string) => void;
  texto?: string;
  className?: string;
  /** Botón principal (fondo oscuro) en vez del blanco por defecto. */
  oscuro?: boolean;
}) {
  const { t } = useI18n();
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function alElegir(archivo: File) {
    setLeyendo(true);
    setError(null);
    try {
      const codigo = await leerQrDeImagen(archivo);
      if (codigo) onCodigo(codigo);
      else setError(t.qr.noEncontrado);
    } catch {
      setError(t.qr.noAbrio);
    } finally {
      setLeyendo(false);
    }
  }

  return (
    <span className="inline-flex flex-col">
      <ElegirImagen
        onArchivo={alElegir}
        disabled={leyendo}
        className={clsx(
          "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm disabled:opacity-60",
          oscuro ? "bg-oscuro text-white hover:bg-oscuro/90" : "bg-white ring-1 ring-linea hover:bg-fondo",
          className,
        )}
      >
        {leyendo ? <Loader2 className="size-4 animate-spin" /> : <QrCode className="size-4" />}
        {leyendo ? t.qr.leyendo : (texto ?? t.qr.escanear)}
      </ElegirImagen>
      {error && (
        <span role="alert" className="mt-1 max-w-64 text-xs text-peligro">
          {error}
        </span>
      )}
    </span>
  );
}
