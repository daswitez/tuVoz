"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { MapPin, Pencil, Store, X } from "lucide-react";
import { Boton, Campo, MensajeError } from "@/components/ui";
import { useFormAccion } from "@/components/use-form-accion";
import type { EstadoForm, Sucursal } from "@/lib/tipos";
import { useI18n } from "@/i18n/cliente";
import { crearSucursal, desactivarSucursal, editarSucursal } from "./actions";

export function FormNuevaSucursal() {
  const { t } = useI18n();
  const [estado, onSubmit, pendiente] = useFormAccion(crearSucursal);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) form.current?.reset();
  }, [estado]);

  return (
    <form ref={form} onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <Campo label={t.comun.nombre} name="nombre" placeholder={t.sucursales.nombrePlaceholder} required />
      <Campo label={t.sucursales.direccionOpcional} name="direccion" placeholder={t.sucursales.direccionPlaceholder} />
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? t.comun.creando : t.comun.crear}
      </Boton>
      <div className="sm:col-span-3 empty:hidden">
        <MensajeError mensaje={estado?.error} />
      </div>
    </form>
  );
}

export function FilaSucursal({
  sucursal,
  asignados,
  editable,
  unica,
}: {
  sucursal: Sucursal;
  asignados: number;
  editable: boolean;
  unica: boolean;
}) {
  const { t } = useI18n();
  const [editando, setEditando] = useState(false);
  const [error, setError] = useState<string>();
  const [pendiente, iniciar] = useTransition();
  const [estado, onSubmit, guardando] = useFormAccion(async (previo: EstadoForm, formData: FormData) => {
    const r = await editarSucursal(sucursal.id, previo, formData);
    if (r?.ok) setEditando(false);
    return r;
  });

  if (editando) {
    return (
      <li className="rounded-2xl bg-white p-4 ring-1 ring-black/5">
        <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Campo label={t.comun.nombre} name="nombre" defaultValue={sucursal.nombre} required autoFocus />
          <Campo label={t.sucursales.direccion} name="direccion" defaultValue={sucursal.direccion ?? ""} />
          <div className="flex gap-2">
            <Boton type="submit" disabled={guardando}>
              {t.comun.guardar}
            </Boton>
            <Boton type="button" variante="fantasma" onClick={() => setEditando(false)} aria-label={t.comun.cancelar}>
              <X className="size-4" />
            </Boton>
          </div>
          <div className="sm:col-span-3 empty:hidden">
            <MensajeError mensaje={estado?.error} />
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className="rounded-2xl bg-white px-4 py-3 ring-1 ring-black/5">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-fondo">
          <Store className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{sucursal.nombre}</p>
          <p className="flex items-center gap-1 truncate text-xs text-suave">
            {sucursal.direccion && (
              <>
                <MapPin className="size-3" /> {sucursal.direccion} ·
              </>
            )}{" "}
            {t.sucursales.asignados(asignados)}
          </p>
        </div>
        {editable && (
          <>
            <button onClick={() => setEditando(true)} aria-label={t.comun.editar} className="grid size-8 place-items-center rounded-full text-suave hover:bg-fondo">
              <Pencil className="size-4" />
            </button>
            {!unica && (
              <Boton
                variante="fantasma"
                className="px-3 py-1.5 text-xs"
                disabled={pendiente}
                onClick={() => {
                  if (!confirm(t.sucursales.confirmarCerrar(sucursal.nombre))) return;
                  setError(undefined);
                  iniciar(async () => {
                    const r = await desactivarSucursal(sucursal.id);
                    if (r.error) setError(r.error);
                  });
                }}
              >
                {t.sucursales.cerrar}
              </Boton>
            )}
          </>
        )}
      </div>
      {error && (
        <div className="mt-2">
          <MensajeError mensaje={error} />
        </div>
      )}
    </li>
  );
}
