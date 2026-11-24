"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { COOKIE_NEGOCIO, obtenerSesion } from "@/lib/contexto";
import type { EstadoForm } from "@/lib/tipos";

async function activarNegocio(id: string) {
  (await cookies()).set(COOKIE_NEGOCIO, id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
}

const esquemaNegocio = z.object({
  nombre: z.string().trim().min(2, "Escribe el nombre del negocio").max(80),
  moneda: z.string().length(3),
});

export async function crearNegocio(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const datos = esquemaNegocio.safeParse({ nombre: formData.get("nombre"), moneda: formData.get("moneda") });
  if (!datos.success) return { error: datos.error.issues[0].message };

  const { supabase } = await obtenerSesion();
  const { data, error } = await supabase.rpc("crear_negocio", { p_nombre: datos.data.nombre, p_moneda: datos.data.moneda });
  if (error) return { error: error.message };

  await activarNegocio(data as string);
  revalidatePath("/", "layout");
  redirect("/");
}

export async function unirseConCodigo(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const codigo = String(formData.get("codigo") ?? "").trim().toUpperCase();
  if (!codigo) return { error: "Escribe el código" };

  const { supabase } = await obtenerSesion();
  const { data, error } = await supabase.rpc("unirse_con_codigo", { p_codigo: codigo });
  if (error) return { error: error.message };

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
