"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { COOKIE_NEGOCIO, obtenerContexto } from "@/lib/contexto";
import { i18nAccion } from "@/i18n/servidor";
import { traducirErrorBd } from "@/i18n/diccionarios";
import type { EstadoForm } from "@/lib/tipos";

const esquemaInvitacion = z.object({
  rol: z.enum(["admin", "empleado"]),
  usos: z.enum(["1", "ilimitado"]),
  dias: z.coerce.number().int().min(1).max(90),
  sucursal_id: z.string().optional(),
});

export async function crearInvitacion(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { t } = await i18nAccion();
  const datos = esquemaInvitacion.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { error: t.comun.datosInvalidos };

  const { supabase, negocio } = await obtenerContexto();
  const { error } = await supabase.rpc("crear_invitacion", {
    p_negocio_id: negocio.id,
    p_rol: datos.data.rol,
    p_usos_max: datos.data.usos === "1" ? 1 : null,
    p_dias: datos.data.dias,
    p_sucursal_id: datos.data.sucursal_id && datos.data.sucursal_id !== "todas" ? datos.data.sucursal_id : null,
  });
  if (error) return { error: traducirErrorBd(error.message, t) };

  revalidatePath("/equipo");
  return { ok: true };
}

export async function revocarInvitacion(id: string) {
  const { supabase, negocio } = await obtenerContexto();
  await supabase.from("invitaciones").delete().eq("id", id).eq("negocio_id", negocio.id);
  revalidatePath("/equipo");
}

export async function cambiarRol(userId: string, rol: string): Promise<{ error?: string }> {
  const { supabase, negocio } = await obtenerContexto();
  const { error } = await supabase.rpc("cambiar_rol", { p_negocio_id: negocio.id, p_user_id: userId, p_rol: rol });
  if (error) return { error: traducirErrorBd(error.message, (await i18nAccion()).t) };
  revalidatePath("/equipo");
  return {};
}

export async function quitarMiembro(userId: string): Promise<{ error?: string }> {
  const { supabase, negocio, userId: yo } = await obtenerContexto();
  const { error } = await supabase.rpc("quitar_miembro", { p_negocio_id: negocio.id, p_user_id: userId });
  if (error) return { error: traducirErrorBd(error.message, (await i18nAccion()).t) };

  if (userId === yo) {
    // Salió del negocio
    (await cookies()).delete(COOKIE_NEGOCIO);
    revalidatePath("/", "layout");
    redirect("/bienvenida");
  }
  revalidatePath("/equipo");
  return {};
}

export async function asignarSucursal(userId: string, sucursalId: string | null): Promise<{ error?: string }> {
  const { supabase, negocio } = await obtenerContexto();
  const { error } = await supabase.rpc("asignar_sucursal", {
    p_negocio_id: negocio.id,
    p_user_id: userId,
    p_sucursal_id: sucursalId,
  });
  if (error) return { error: traducirErrorBd(error.message, (await i18nAccion()).t) };
  revalidatePath("/equipo");
  revalidatePath("/sucursales");
  return {};
}
