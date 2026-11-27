"use client";

import { useRouter } from "next/navigation";
import { BotonLeerQr } from "./leer-qr";

/** Escanea la etiqueta QR de un producto y abre su ficha (o avisa si nadie la tiene). */
export function BuscarPorQr({ texto = "Buscar con QR", className }: { texto?: string; className?: string }) {
  const router = useRouter();
  return (
    <BotonLeerQr texto={texto} className={className} onCodigo={(c) => router.push(`/productos?qr=${encodeURIComponent(c)}`)} />
  );
}
