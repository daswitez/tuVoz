"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { COOKIE_SUCURSAL, TODAS, obtenerContexto } from "@/lib/contexto";
import type { EstadoForm } from "@/lib/tipos";

const SIN_PERMISO = "Solo el dueño o un administrador puede gestionar sucursales";

/** Cambia la sucursal con la que se está trabajando (o "todas"). */
export async function elegirSucursal(id: string) {
  const { sucursales, puedeVerTodas } = await obtenerContexto();
  if (!(id === TODAS && puedeVerTodas) && !sucursales.some((s) => s.id === id)) return;
  (await cookies()).set(COOKIE_SUCURSAL, id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
}

const esquema = z.object({
  nombre: z.string().trim().min(1, "Escribe un nombre").max(60),
  direccion: z.string().trim().max(200).optional(),
});

function mensajeError(error: { code?: string; message: string }) {
  return error.code === "23505" ? "Ya existe una sucursal con ese nombre" : error.message;
}

export async function crearSucursal(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const datos = esquema.safeParse({ nombre: formData.get("nombre"), direccion: formData.get("direccion") ?? undefined });
  if (!datos.success) return { error: datos.error.issues[0].message };

  const { supabase, negocio, esAdmin } = await obtenerContexto();
  if (!esAdmin) return { error: SIN_PERMISO };
  const { error } = await supabase
    .from("sucursales")
    .insert({ negocio_id: negocio.id, nombre: datos.data.nombre, direccion: datos.data.direccion || null });
  if (error) return { error: mensajeError(error) };

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function editarSucursal(id: string, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const datos = esquema.safeParse({ nombre: formData.get("nombre"), direccion: formData.get("direccion") ?? undefined });
  if (!datos.success) return { error: datos.error.issues[0].message };

  const { supabase, esAdmin } = await obtenerContexto();
  if (!esAdmin) return { error: SIN_PERMISO };
  const { error } = await supabase
    .from("sucursales")
    .update({ nombre: datos.data.nombre, direccion: datos.data.direccion || null })
    .eq("id", id);
  if (error) return { error: mensajeError(error) };

  revalidatePath("/", "layout");
  return { ok: true };
}

/** Baja lógica: deja de aparecer, pero conserva su historial de ventas. */
export async function desactivarSucursal(id: string): Promise<{ error?: string }> {
  const { supabase, esAdmin, sucursales } = await obtenerContexto();
  if (!esAdmin) return { error: SIN_PERMISO };
  if (sucursales.length <= 1) return { error: "Tu negocio necesita al menos una sucursal activa" };

  const { data: conStock } = await supabase.from("stock_sucursal").select("producto_id").eq("sucursal_id", id).gt("stock", 0).limit(1);
  if (conStock?.length) return { error: "Esta sucursal todavía tiene stock. Traspásalo a otra sucursal antes de cerrarla." };

  const { error } = await supabase.from("sucursales").update({ activa: false }).eq("id", id);
  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return {};
}
