"use client";

import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";
import { useI18n } from "@/i18n/cliente";

export function Boton({
  variante = "primario",
  className,
  ...props
}: ComponentProps<"button"> & { variante?: "primario" | "secundario" | "peligro" | "fantasma" }) {
  return (
    <button
      {...props}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
        variante === "primario" && "bg-oscuro text-white hover:bg-black",
        variante === "secundario" && "bg-white text-tinta ring-1 ring-linea hover:bg-panel",
        variante === "peligro" && "bg-peligro/10 text-peligro hover:bg-peligro/20",
        variante === "fantasma" && "text-suave hover:bg-black/5 hover:text-tinta",
        className,
      )}
    />
  );
}

export function Campo({
  label,
  ayuda,
  className,
  ...props
}: ComponentProps<"input"> & { label: string; ayuda?: string }) {
  return (
    <label className={clsx("block", className)}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input
        {...props}
        className="w-full rounded-xl border border-linea bg-white px-3.5 py-2.5 text-sm outline-none transition placeholder:text-suave/60 focus:border-oscuro focus:ring-2 focus:ring-oscuro/10"
      />
      {ayuda && <span className="mt-1 block text-xs text-suave">{ayuda}</span>}
    </label>
  );
}

export function Selector({
  label,
  children,
  className,
  ...props
}: ComponentProps<"select"> & { label: string }) {
  return (
    <label className={clsx("block", className)}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <select
        {...props}
        className="w-full rounded-xl border border-linea bg-white px-3.5 py-2.5 text-sm outline-none focus:border-oscuro focus:ring-2 focus:ring-oscuro/10"
      >
        {children}
      </select>
    </label>
  );
}

export function MensajeError({ mensaje }: { mensaje?: string }) {
  if (!mensaje) return null;
  return (
    <p role="alert" className="rounded-xl bg-peligro/10 px-3.5 py-2.5 text-sm text-peligro">
      {mensaje}
    </p>
  );
}

export function Tarjeta({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={clsx("rounded-3xl bg-white p-5 ring-1 ring-black/5", className)}>{children}</div>;
}

export function Encabezado({ titulo, subtitulo, accion }: { titulo: string; subtitulo?: string; accion?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
        {subtitulo && <p className="text-sm text-suave">{subtitulo}</p>}
      </div>
      {accion}
    </div>
  );
}

export function Vacio({ titulo, texto, accion }: { titulo: string; texto?: string; accion?: ReactNode }) {
  return (
    <div className="rounded-3xl border-2 border-dashed border-linea px-6 py-12 text-center">
      <p className="font-medium">{titulo}</p>
      {texto && <p className="mt-1 text-sm text-suave">{texto}</p>}
      {accion && <div className="mt-4">{accion}</div>}
    </div>
  );
}

export function Cargando({ filas = 4 }: { filas?: number }) {
  const { t } = useI18n();
  return (
    <div className="space-y-3" aria-busy="true" aria-label={t.comun.cargando}>
      {Array.from({ length: filas }).map((_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-2xl bg-black/5" />
      ))}
    </div>
  );
}
