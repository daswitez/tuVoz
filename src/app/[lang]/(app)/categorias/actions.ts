"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { obtenerContexto, requerirAdmin } from "@/lib/contexto";
import { i18nAccion } from "@/i18n/servidor";
import { traducirErrorBd, type Diccionario } from "@/i18n/diccionarios";
import type { EstadoForm } from "@/lib/tipos";

const esquema = (t: Diccionario) =>
  z.object({
    nombre: z.string().trim().min(1, t.categorias.escribeNombre).max(60),
    color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  });

function mensajeError(error: { code?: string; message: string }, t: Diccionario) {
  return error.code === "23505" ? t.categorias.repetida : traducirErrorBd(error.message, t);
}

export async function crearCategoria(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { t } = await i18nAccion();
  const datos = esquema(t).safeParse(Object.fromEntries(formData));
  if (!datos.success) return { error: datos.error.issues[0].message };

  const { supabase, negocio, esAdmin } = await obtenerContexto();
  if (!esAdmin) return { error: t.comun.sinPermiso };
  const { error } = await supabase
    .from("categorias")
    .insert({ negocio_id: negocio.id, nombre: datos.data.nombre, color: datos.data.color || null });
  if (error) return { error: mensajeError(error, t) };

  revalidatePath("/categorias");
  return { ok: true };
}

export async function renombrarCategoria(id: string, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { t } = await i18nAccion();
  const datos = esquema(t).safeParse(Object.fromEntries(formData));
  if (!datos.success) return { error: datos.error.issues[0].message };

  const { supabase, esAdmin } = await obtenerContexto();
  if (!esAdmin) return { error: t.comun.sinPermiso };
  const { error } = await supabase
    .from("categorias")
    .update({ nombre: datos.data.nombre, color: datos.data.color || null })
    .eq("id", id);
  if (error) return { error: mensajeError(error, t) };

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
