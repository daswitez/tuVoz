"use server";

import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { crearClienteServidor } from "@/lib/supabase/server";
import { COOKIE_NEGOCIO } from "@/lib/contexto";
import { i18nAccion } from "@/i18n/servidor";
import type { EstadoForm } from "@/lib/tipos";

/** Solo rutas internas, para evitar redirecciones abiertas. */
function destinoSeguro(v: FormDataEntryValue | null) {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
}

async function esquemas() {
  const { t } = await i18nAccion();
  const login = z.object({
    email: z.email(t.auth.emailInvalido),
    password: z.string().min(6, t.auth.contrasenaCorta),
  });
  const registro = login.extend({
    nombre: z.string().trim().min(2, t.auth.escribeTuNombre).max(80),
  });
  return { t, login, registro };
}

export async function iniciarSesion(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { t, login } = await esquemas();
  const datos = login.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!datos.success) return { error: datos.error.issues[0].message };

  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.signInWithPassword(datos.data);
  if (error) {
    if (error.code === "email_not_confirmed") return { error: t.auth.confirmaCorreo };
    if (error.status === 429) return { error: t.auth.demasiadosIntentos };
    return { error: t.auth.credencialesIncorrectas };
  }

  redirect(destinoSeguro(formData.get("next")));
}

export async function registrarse(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { t, registro } = await esquemas();
  const datos = registro.safeParse({
    nombre: formData.get("nombre"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!datos.success) return { error: datos.error.issues[0].message };

  const supabase = await crearClienteServidor();
  const origen = (await headers()).get("origin") ?? "";
  const { data, error } = await supabase.auth.signUp({
    email: datos.data.email,
    password: datos.data.password,
    options: {
      data: { nombre: datos.data.nombre },
      emailRedirectTo: `${origen}/auth/confirm`,
    },
  });
  if (error) {
    if (error.code === "user_already_exists") return { error: t.auth.yaExisteCuenta };
    if (error.status === 429) return { error: t.auth.demasiadosIntentos };
    return { error: error.message };
  }

  // Con "Confirm email" activo en Supabase no hay sesión todavía.
  if (!data.session) return { ok: true };
  redirect(destinoSeguro(formData.get("next")));
}

export async function cerrarSesion() {
  const supabase = await crearClienteServidor();
  await supabase.auth.signOut();
  (await cookies()).delete(COOKIE_NEGOCIO);
  redirect("/login");
}
