"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import type { EstadoForm } from "@/lib/tipos";

/**
 * Igual que useActionState, pero sin el reseteo automático del formulario de React 19:
 * si la acción devuelve un error, el usuario no pierde lo que escribió.
 */
export function useFormAccion(accion: (estado: EstadoForm, formData: FormData) => Promise<EstadoForm>) {
  const [estado, enviar, pendiente] = useActionState(accion, undefined);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const formData = new FormData(e.currentTarget, submitter);
    startTransition(() => enviar(formData));
  }

  return [estado, onSubmit, pendiente] as const;
}
