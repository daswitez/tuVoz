"use server";

import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { crearClienteServidor } from "@/lib/supabase/server";
import { COOKIE_NEGOCIO } from "@/lib/contexto";
import type { EstadoForm } from "@/lib/tipos";

/** Solo rutas internas, para evitar redirecciones abiertas. */
function destinoSeguro(v: FormDataEntryValue | null) {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
}

const esquemaLogin = z.object({
  email: z.email("Email inválido"),
  password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres"),
});

export async function iniciarSesion(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const datos = esquemaLogin.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!datos.success) return { error: datos.error.issues[0].message };

  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.signInWithPassword(datos.data);
  if (error) {
    return { error: error.code === "email_not_confirmed" ? "Debes confirmar tu correo primero" : "Email o contraseña incorrectos" };
  }

  redirect(destinoSeguro(formData.get("next")));
}

const esquemaRegistro = esquemaLogin.extend({
  nombre: z.string().trim().min(2, "Escribe tu nombre"),
});

export async function registrarse(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const datos = esquemaRegistro.safeParse({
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
    return { error: error.code === "user_already_exists" ? "Ya existe una cuenta con ese email" : error.message };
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
