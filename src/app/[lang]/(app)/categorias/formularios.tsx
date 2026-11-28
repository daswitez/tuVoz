"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { Boton, MensajeError } from "@/components/ui";
import { crearCategoria, eliminarCategoria, renombrarCategoria } from "./actions";
import type { EstadoForm } from "@/lib/tipos";
import { useI18n } from "@/i18n/cliente";

const COLORES = ["#c6d1b8", "#f4d98c", "#a9abf5", "#f2b8a2", "#9fd3e0", "#e2c2e8", "#d9d4c7"];

function SelectorColor({ inicial }: { inicial?: string | null }) {
  return (
    <div className="flex gap-1.5">
      {COLORES.map((c) => (
        <label key={c} className="cursor-pointer">
          <input type="radio" name="color" value={c} defaultChecked={c === (inicial ?? COLORES[0])} className="peer sr-only" />
          <span
            className="block size-6 rounded-full ring-2 ring-transparent ring-offset-2 peer-checked:ring-oscuro"
            style={{ background: c }}
          />
        </label>
      ))}
    </div>
  );
}

export function FormNuevaCategoria() {
  const { t } = useI18n();
  const [estado, accion, pendiente] = useActionState(crearCategoria, undefined);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) form.current?.reset();
  }, [estado]);

  return (
    <form ref={form} action={accion} className="space-y-3">
      <div className="flex gap-2">
        <input
          name="nombre"
          required
          placeholder={t.categorias.nuevaPlaceholder}
          className="min-w-0 flex-1 rounded-xl border border-linea px-3.5 py-2.5 text-sm outline-none focus:border-oscuro"
        />
        <Boton type="submit" disabled={pendiente}>
          {pendiente ? "..." : t.comun.crear}
        </Boton>
      </div>
      <SelectorColor />
      <MensajeError mensaje={estado?.error} />
    </form>
  );
}

export function FilaCategoria({
  categoria,
  totalProductos,
  editable,
}: {
  categoria: { id: string; nombre: string; color: string | null };
  totalProductos: number;
  editable: boolean;
}) {
  const { t } = useI18n();
  const [editando, setEditando] = useState(false);
  const [estado, accion, pendiente] = useActionState(async (previo: EstadoForm, formData: FormData) => {
    const r = await renombrarCategoria(categoria.id, previo, formData);
    if (r?.ok) setEditando(false);
    return r;
  }, undefined);
  const [borrando, iniciarBorrado] = useTransition();

  if (editando) {
    return (
      <li className="rounded-2xl bg-white p-3 ring-1 ring-black/5">
        <form action={accion} className="space-y-3">
          <div className="flex gap-2">
            <input
              name="nombre"
              defaultValue={categoria.nombre}
              autoFocus
              required
              className="min-w-0 flex-1 rounded-xl border border-linea px-3 py-2 text-sm outline-none focus:border-oscuro"
            />
            <button disabled={pendiente} aria-label={t.comun.guardar} className="grid size-9 place-items-center rounded-full bg-oscuro text-white">
              <Check className="size-4" />
            </button>
            <button type="button" onClick={() => setEditando(false)} aria-label={t.comun.cancelar} className="grid size-9 place-items-center rounded-full bg-fondo">
              <X className="size-4" />
            </button>
          </div>
          <SelectorColor inicial={categoria.color} />
          <MensajeError mensaje={estado?.error} />
        </form>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 ring-1 ring-black/5">
      <span className="size-3 shrink-0 rounded-full" style={{ background: categoria.color ?? "#d9d4c7" }} />
      <span className="flex-1 truncate font-medium">{categoria.nombre}</span>
      <span className="text-xs text-suave">{t.categorias.productos(totalProductos)}</span>
      {editable && (
        <>
      <button onClick={() => setEditando(true)} aria-label={t.comun.editar} className="grid size-8 place-items-center rounded-full text-suave hover:bg-fondo">
        <Pencil className="size-4" />
      </button>
      <button
        disabled={borrando}
        aria-label={t.comun.eliminar}
        onClick={() => {
          if (confirm(t.categorias.confirmarEliminar(categoria.nombre, totalProductos))) {
            iniciarBorrado(() => eliminarCategoria(categoria.id));
          }
        }}
        className="grid size-8 place-items-center rounded-full text-suave hover:bg-peligro/10 hover:text-peligro"
      >
        <Trash2 className="size-4" />
      </button>
        </>
      )}
    </li>
  );
}
