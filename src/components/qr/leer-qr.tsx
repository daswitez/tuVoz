"use client";

import { useRef, useState } from "react";
import clsx from "clsx";
import { Loader2, QrCode } from "lucide-react";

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
 * Botón que abre la cámara (en celular) o el selector de archivos (en compu),
 * lee el QR de la foto y entrega su contenido.
 */
export function BotonLeerQr({
  onCodigo,
  texto = "Escanear QR",
  className,
}: {
  onCodigo: (codigo: string) => void;
  texto?: string;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function alElegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    setLeyendo(true);
    setError(null);
    try {
      const codigo = await leerQrDeImagen(archivo);
      if (codigo) onCodigo(codigo);
      else setError("No encontramos un QR en la foto. Prueba más cerca y con buena luz.");
    } catch {
      setError("No se pudo abrir la imagen.");
    } finally {
      setLeyendo(false);
    }
  }

  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={leyendo}
        className={clsx(
          "inline-flex items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm ring-1 ring-linea hover:bg-fondo disabled:opacity-60",
          className,
        )}
      >
        {leyendo ? <Loader2 className="size-4 animate-spin" /> : <QrCode className="size-4" />}
        {leyendo ? "Leyendo..." : texto}
      </button>
      <input ref={input} type="file" accept="image/*" onChange={alElegir} className="hidden" />
      {error && (
        <span role="alert" className="mt-1 max-w-64 text-xs text-peligro">
          {error}
        </span>
      )}
    </span>
  );
}
