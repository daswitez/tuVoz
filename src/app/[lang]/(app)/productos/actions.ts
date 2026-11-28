"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { obtenerContexto, requerirAdmin } from "@/lib/contexto";
import { numeroDeForm } from "@/lib/formato";
import { i18nAccion } from "@/i18n/servidor";
import { traducirErrorBd, type Diccionario } from "@/i18n/diccionarios";
import type { EstadoForm } from "@/lib/tipos";

const MAX_FOTO = 5 * 1024 * 1024;
const TIPOS_FOTO = ["image/jpeg", "image/png", "image/webp"];

function esquemaProducto(t: Diccionario) {
  return z.object({
    nombre: z.string().trim().min(1, t.productos.nombreObligatorio).max(120),
    descripcion: z.string().trim().max(500).nullable(),
    categoria_id: z.uuid().nullable(),
    unidad: z.string().trim().min(1).max(20),
    alias: z.array(z.string().max(60)).max(20),
    precio_venta: z.number({ error: t.productos.precioVentaInvalido }).min(0, t.productos.precioNegativo),
    precio_costo: z.number({ error: t.productos.precioCostoInvalido }).min(0).nullable(),
    stock_minimo: z.number({ error: t.productos.stockMinimoInvalido }).min(0),
    codigo_qr: z.string().trim().max(500, t.productos.qrLargo).nullable(),
  });
}

/** Traduce el error de QR repetido a algo entendible. */
function mensajeError(e: { code?: string; message: string }, t: Diccionario) {
  if (e.code === "23505" && e.message.includes("codigo_qr")) return t.productos.qrRepetido;
  return traducirErrorBd(e.message, t);
}

function leerProducto(formData: FormData, t: Diccionario) {
  const texto = (k: string) => {
    const v = String(formData.get(k) ?? "").trim();
    return v === "" ? null : v;
  };
  return esquemaProducto(t).safeParse({
    nombre: texto("nombre") ?? "",
    descripcion: texto("descripcion"),
    categoria_id: texto("categoria_id"),
    unidad: texto("unidad") ?? "unidad",
    alias: String(formData.get("alias") ?? "")
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean),
    precio_venta: numeroDeForm(formData.get("precio_venta")),
    precio_costo: numeroDeForm(formData.get("precio_costo")),
    stock_minimo: numeroDeForm(formData.get("stock_minimo")) ?? 0,
    codigo_qr: texto("codigo_qr"),
  });
}

async function subirFoto(formData: FormData, negocioId: string, t: Diccionario) {
  const foto = formData.get("foto");
  if (!(foto instanceof File) || foto.size === 0) return { path: null as string | null };
  if (!TIPOS_FOTO.includes(foto.type)) return { error: t.productos.fotoTipo };
  if (foto.size > MAX_FOTO) return { error: t.productos.fotoPeso };

  const { supabase } = await obtenerContexto();
  const ext = foto.type.split("/")[1].replace("jpeg", "jpg");
  const path = `${negocioId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("productos").upload(path, foto, { contentType: foto.type });
  if (error) return { error: t.productos.fotoNoSubio(error.message) };
  return { path };
}

export async function crearProducto(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { t } = await i18nAccion();
  const datos = leerProducto(formData, t);
  if (!datos.success) return { error: datos.error.issues[0].message };
  const stockInicial = numeroDeForm(formData.get("stock_inicial")) ?? 0;
  if (Number.isNaN(stockInicial) || stockInicial < 0) return { error: t.productos.stockInicialInvalido };

  const { supabase, negocio, esAdmin, userId, sucursales } = await obtenerContexto();
  if (!esAdmin) return { error: t.comun.sinPermiso };
  const sucursalId = String(formData.get("sucursal_id") ?? "") || sucursales[0]?.id;
  const foto = await subirFoto(formData, negocio.id, t);
  if ("error" in foto) return { error: foto.error };

  const { data, error } = await supabase
    .from("productos")
    .insert({ ...datos.data, negocio_id: negocio.id, foto_path: foto.path, creado_por: userId })
    .select("id")
    .single();
  if (error) return { error: mensajeError(error, t) };

  if (stockInicial > 0 && sucursalId) {
    const { error: e } = await supabase.rpc("mover_stock", {
      p_producto_id: data.id,
      p_sucursal_id: sucursalId,
      p_cantidad: stockInicial,
      p_tipo: "inicial",
    });
    if (e) return { error: t.productos.stockInicialFallo(traducirErrorBd(e.message, t)) };
  }

  revalidatePath("/productos");
  redirect(formData.get("seguir") ? `/productos/nuevo?creado=${Date.now()}` : "/productos");
}

export async function actualizarProducto(id: string, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { t } = await i18nAccion();
  const datos = leerProducto(formData, t);
  if (!datos.success) return { error: datos.error.issues[0].message };

  const { supabase, negocio, esAdmin } = await obtenerContexto();
  if (!esAdmin) return { error: t.comun.sinPermiso };
  const { data: actual } = await supabase.from("productos").select("foto_path").eq("id", id).eq("negocio_id", negocio.id).single();

  const foto = await subirFoto(formData, negocio.id, t);
  if ("error" in foto) return { error: foto.error };
  const quitarFoto = formData.get("quitar_foto") === "on";

  const cambios: Record<string, unknown> = { ...datos.data };
  if (foto.path) cambios.foto_path = foto.path;
  else if (quitarFoto) cambios.foto_path = null;

  const { error } = await supabase.from("productos").update(cambios).eq("id", id).eq("negocio_id", negocio.id);
  if (error) return { error: mensajeError(error, t) };

  if ((foto.path || quitarFoto) && actual?.foto_path) {
    await supabase.storage.from("productos").remove([actual.foto_path]);
  }

  revalidatePath("/productos");
  revalidatePath(`/productos/${id}`);
  redirect(`/productos/${id}`);
}

/** Baja lógica: el producto deja de aparecer pero se conserva en ventas pasadas. */
export async function desactivarProducto(id: string) {
  const { supabase, negocio } = await requerirAdmin();
  await supabase.from("productos").update({ activo: false }).eq("id", id).eq("negocio_id", negocio.id);
  revalidatePath("/productos");
  redirect("/productos");
}

export async function moverStock(id: string, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { t } = await i18nAccion();
  const modo = formData.get("modo");
  const valor = numeroDeForm(formData.get("cantidad"));
  const nota = String(formData.get("nota") ?? "").trim().slice(0, 300) || null;
  if (valor == null || Number.isNaN(valor)) return { error: t.productos.escribeCantidad };

  const { supabase, esAdmin, sucursales } = await obtenerContexto();
  const sucursalId = String(formData.get("sucursal_id") ?? "");
  if (!sucursales.some((s) => s.id === sucursalId)) return { error: t.productos.eligeSucursal };
  let delta = valor;
  let tipo = "entrada";

  if (modo === "entrada") {
    if (valor <= 0) return { error: t.productos.entradaPositiva };
  } else {
    if (!esAdmin) return { error: t.productos.soloAdminCorrige };
    // Corrección: el usuario indica el stock real contado en esa sucursal
    if (valor < 0) return { error: t.productos.stockRealNegativo };
    const { data } = await supabase
      .from("stock_sucursal")
      .select("stock")
      .eq("producto_id", id)
      .eq("sucursal_id", sucursalId)
      .maybeSingle();
    delta = valor - Number(data?.stock ?? 0);
    tipo = "ajuste";
    if (delta === 0) return { error: t.productos.stockYaEs };
  }

  const { error } = await supabase.rpc("mover_stock", {
    p_producto_id: id,
    p_sucursal_id: sucursalId,
    p_cantidad: delta,
    p_tipo: tipo,
    p_nota: nota,
  });
  if (error) return { error: traducirErrorBd(error.message, t) };

  revalidatePath(`/productos/${id}`);
  revalidatePath("/productos");
  return { ok: true };
}

export async function transferirStock(id: string, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { t } = await i18nAccion();
  const origen = String(formData.get("origen") ?? "");
  const destino = String(formData.get("destino") ?? "");
  const cantidad = numeroDeForm(formData.get("cantidad"));
  const nota = String(formData.get("nota") ?? "").trim().slice(0, 300) || null;
  if (!origen || !destino) return { error: t.productos.eligeSucursales };
  if (origen === destino) return { error: t.productos.sucursalesDistintas };
  if (cantidad == null || Number.isNaN(cantidad) || cantidad <= 0) return { error: t.productos.cantidadMayorCero };

  const { supabase, esAdmin } = await obtenerContexto();
  if (!esAdmin) return { error: t.comun.sinPermiso };
  const { error } = await supabase.rpc("transferir_stock", {
    p_producto_id: id,
    p_origen_id: origen,
    p_destino_id: destino,
    p_cantidad: cantidad,
    p_nota: nota,
  });
  if (error) return { error: traducirErrorBd(error.message, t) };

  revalidatePath(`/productos/${id}`);
  revalidatePath("/productos");
  return { ok: true };
}

/** Asigna (o quita, con null) la etiqueta QR leída de una foto, sin pasar por el formulario completo. */
export async function asignarQr(id: string, codigo: string | null): Promise<EstadoForm> {
  const { t } = await i18nAccion();
  const valor = codigo?.trim() || null;
  if (valor && valor.length > 500) return { error: t.productos.qrDemasiadoTexto };
  const { supabase, esAdmin, negocio } = await obtenerContexto();
  if (!esAdmin) return { error: t.comun.sinPermiso };
  const { error } = await supabase.from("productos").update({ codigo_qr: valor }).eq("id", id).eq("negocio_id", negocio.id);
  if (error) return { error: mensajeError(error, t) };
  revalidatePath(`/productos/${id}`);
  return { ok: true };
}
