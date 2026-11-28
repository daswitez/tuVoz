"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { COOKIE_NEGOCIO, obtenerSesion } from "@/lib/contexto";
import { i18nAccion } from "@/i18n/servidor";
import { traducirErrorBd } from "@/i18n/diccionarios";
import type { EstadoForm } from "@/lib/tipos";

async function activarNegocio(id: string) {
  (await cookies()).set(COOKIE_NEGOCIO, id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
}

export async function crearNegocio(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { t } = await i18nAccion();
  const esquemaNegocio = z.object({
    nombre: z.string().trim().min(2, t.bienvenida.escribeNombreNegocio).max(80),
    moneda: z.string().length(3),
  });
  const datos = esquemaNegocio.safeParse({ nombre: formData.get("nombre"), moneda: formData.get("moneda") });
  if (!datos.success) return { error: datos.error.issues[0].message };

  const { supabase } = await obtenerSesion();
  const { data, error } = await supabase.rpc("crear_negocio", { p_nombre: datos.data.nombre, p_moneda: datos.data.moneda });
  if (error) return { error: traducirErrorBd(error.message, t) };

  await activarNegocio(data as string);
  revalidatePath("/", "layout");
  redirect("/");
}

export async function unirseConCodigo(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { t } = await i18nAccion();
  const codigo = String(formData.get("codigo") ?? "").trim().toUpperCase().slice(0, 16);
  if (!codigo) return { error: t.bienvenida.escribeCodigo };

  const { supabase } = await obtenerSesion();
  const { data, error } = await supabase.rpc("unirse_con_codigo", { p_codigo: codigo });
  if (error) return { error: traducirErrorBd(error.message, t) };

  await activarNegocio(data as string);
  revalidatePath("/", "layout");
  redirect("/");
}

export async function elegirNegocio(id: string) {
  const { negocios } = await obtenerSesion();
  if (!negocios.some((n) => n.id === id)) return;
  await activarNegocio(id);
  revalidatePath("/", "layout");
  redirect("/");
}
