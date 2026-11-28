"use client";

import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n/cliente";
import { BotonLeerQr } from "./leer-qr";

/** Escanea la etiqueta QR de un producto y abre su ficha (o avisa si nadie la tiene). */
export function BuscarPorQr({ texto, className }: { texto?: string; className?: string }) {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <BotonLeerQr texto={texto ?? t.qr.buscarConQr} className={className} onCodigo={(c) => router.push(`/productos?qr=${encodeURIComponent(c)}`)} />
  );
}
