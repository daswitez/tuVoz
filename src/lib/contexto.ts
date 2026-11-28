import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { i18nAccion } from "@/i18n/servidor";
import { crearClienteServidor } from "./supabase/server";
import type { Negocio, Rol, Sucursal } from "./tipos";

export const COOKIE_NEGOCIO = "negocio_activo";
export const COOKIE_SUCURSAL = "sucursal_activa";
export const TODAS = "todas";

/** Usuario logueado (sin exigir negocio). Redirige a /login si no hay sesión. */
export const obtenerSesion = cache(async () => {
  // El cliente de Supabase usa Date.now() (vencimiento del token). Con Cache Components eso
  // solo puede ocurrir en tiempo de request: connection() corta el prerender acá.
  await connection();
  const supabase = await crearClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect("/login");

  const [{ data: perfil }, { data: membresias }] = await Promise.all([
    supabase.from("perfiles").select("nombre, email").eq("id", claims.sub).maybeSingle(),
    supabase
      .from("miembros")
      .select("rol, sucursal_id, negocios(id, nombre, moneda, permitir_stock_negativo)")
      .eq("user_id", claims.sub)
      .order("created_at"),
  ]);

  const negocios = (membresias ?? [])
    .filter((m) => m.negocios)
    .map((m) => ({
      ...(m.negocios as unknown as Negocio),
      rol: m.rol as Rol,
      miSucursalId: (m.sucursal_id as string | null) ?? null,
    }));

  return {
    supabase,
    userId: claims.sub,
    nombre: perfil?.nombre ?? (claims.email as string | undefined) ?? "",
    email: perfil?.email ?? (claims.email as string | undefined) ?? "",
    negocios,
  };
});

/**
 * Usuario + negocio activo (cookie `negocio_activo`, o el primero) + sucursal activa.
 * Si no pertenece a ningún negocio lo manda a /bienvenida.
 *
 * `sucursal` es null cuando se está viendo "Todas las sucursales" (solo para quien no
 * está asignado a una sucursal). Para vender o mover stock hace falta una sucursal concreta.
 */
export const obtenerContexto = cache(async () => {
  const sesion = await obtenerSesion();
  if (!sesion.negocios.length) redirect("/bienvenida");

  const jar = await cookies();
  const elegido = jar.get(COOKIE_NEGOCIO)?.value;
  const actual = sesion.negocios.find((n) => n.id === elegido) ?? sesion.negocios[0];
  const { rol, miSucursalId, ...negocio } = actual;
  const esAdmin = rol === "dueno" || rol === "admin";

  const { data } = await sesion.supabase
    .from("sucursales")
    .select("id, nombre, direccion, activa")
    .eq("negocio_id", negocio.id)
    .eq("activa", true)
    .order("created_at");
  const todas = (data ?? []) as Sucursal[];

  // Empleado asignado a una sucursal: solo ve esa.
  const restringido = !esAdmin && miSucursalId != null && todas.some((s) => s.id === miSucursalId);
  const sucursales = restringido ? todas.filter((s) => s.id === miSucursalId) : todas;
  const puedeVerTodas = !restringido && sucursales.length > 1;

  const cookieSuc = jar.get(COOKIE_SUCURSAL)?.value;
  let sucursal: Sucursal | null;
  if (cookieSuc === TODAS && puedeVerTodas) sucursal = null;
  else sucursal = sucursales.find((s) => s.id === cookieSuc) ?? sucursales[0] ?? null;

  return {
    ...sesion,
    negocio: negocio as Negocio,
    rol,
    esAdmin,
    sucursales,
    sucursal,
    puedeVerTodas,
  };
});

/** Para server actions que solo pueden ejecutar dueño/admin. */
export async function requerirAdmin() {
  const ctx = await obtenerContexto();
  if (!ctx.esAdmin) throw new Error((await i18nAccion()).t.comun.sinPermiso);
  return ctx;
}
