"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { obtenerContexto, requerirAdmin } from "@/lib/contexto";
import type { EstadoForm } from "@/lib/tipos";

const SIN_PERMISO = "Solo el dueño o un administrador puede hacer esto";

const esquema = z.object({
  nombre: z.string().trim().min(1, "Escribe un nombre").max(60),
  color: z.string().optional(),
});

function mensajeError(error: { code?: string; message: string }) {
  return error.code === "23505" ? "Ya existe una categoría con ese nombre" : error.message;
}

export async function crearCategoria(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const datos = esquema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { error: datos.error.issues[0].message };

  const { supabase, negocio, esAdmin } = await obtenerContexto();
  if (!esAdmin) return { error: SIN_PERMISO };
  const { error } = await supabase
    .from("categorias")
    .insert({ negocio_id: negocio.id, nombre: datos.data.nombre, color: datos.data.color || null });
  if (error) return { error: mensajeError(error) };

  revalidatePath("/categorias");
  return { ok: true };
}

export async function renombrarCategoria(id: string, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const datos = esquema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { error: datos.error.issues[0].message };

  const { supabase, esAdmin } = await obtenerContexto();
  if (!esAdmin) return { error: SIN_PERMISO };
  const { error } = await supabase
    .from("categorias")
    .update({ nombre: datos.data.nombre, color: datos.data.color || null })
    .eq("id", id);
  if (error) return { error: mensajeError(error) };

  revalidatePath("/categorias");
  return { ok: true };
}

export async function eliminarCategoria(id: string) {
  const { supabase } = await requerirAdmin();
  // Los productos de la categoría quedan "sin categoría" (on delete set null).
  await supabase.from("categorias").delete().eq("id", id);
  revalidatePath("/categorias");
  revalidatePath("/productos");
}
