"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { obtenerContexto, requerirAdmin } from "@/lib/contexto";
import { numeroDeForm } from "@/lib/formato";
import type { EstadoForm } from "@/lib/tipos";

const SIN_PERMISO = "Solo el dueño o un administrador puede hacer esto";

const MAX_FOTO = 5 * 1024 * 1024;
const TIPOS_FOTO = ["image/jpeg", "image/png", "image/webp"];

const esquemaProducto = z.object({
  nombre: z.string().trim().min(1, "El nombre es obligatorio").max(120),
  descripcion: z.string().trim().max(500).nullable(),
  categoria_id: z.uuid().nullable(),
  unidad: z.string().trim().min(1).max(20),
  alias: z.array(z.string()),
  precio_venta: z.number({ error: "Precio de venta inválido" }).min(0, "El precio no puede ser negativo"),
  precio_costo: z.number({ error: "Precio de costo inválido" }).min(0).nullable(),
  stock_minimo: z.number({ error: "Stock mínimo inválido" }).min(0),
  codigo_qr: z.string().trim().max(500, "El código QR es demasiado largo").nullable(),
});

/** Traduce el error de QR repetido a algo entendible. */
function mensajeError(e: { code?: string; message: string }) {
  if (e.code === "23505" && e.message.includes("codigo_qr")) return "Ese código QR ya está asignado a otro producto";
  return e.message;
}

function leerProducto(formData: FormData) {
  const texto = (k: string) => {
    const v = String(formData.get(k) ?? "").trim();
    return v === "" ? null : v;
  };
  return esquemaProducto.safeParse({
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

async function subirFoto(formData: FormData, negocioId: string) {
  const foto = formData.get("foto");
  if (!(foto instanceof File) || foto.size === 0) return { path: null as string | null };
  if (!TIPOS_FOTO.includes(foto.type)) return { error: "La foto debe ser JPG, PNG o WEBP" };
  if (foto.size > MAX_FOTO) return { error: "La foto pesa más de 5 MB" };

  const { supabase } = await obtenerContexto();
  const ext = foto.type.split("/")[1].replace("jpeg", "jpg");
  const path = `${negocioId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("productos").upload(path, foto, { contentType: foto.type });
  if (error) return { error: `No se pudo subir la foto: ${error.message}` };
  return { path };
}

export async function crearProducto(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const datos = leerProducto(formData);
  if (!datos.success) return { error: datos.error.issues[0].message };
  const stockInicial = numeroDeForm(formData.get("stock_inicial")) ?? 0;
  if (Number.isNaN(stockInicial) || stockInicial < 0) return { error: "Stock inicial inválido" };

  const { supabase, negocio, esAdmin, userId, sucursales } = await obtenerContexto();
  if (!esAdmin) return { error: SIN_PERMISO };
  const sucursalId = String(formData.get("sucursal_id") ?? "") || sucursales[0]?.id;
  const foto = await subirFoto(formData, negocio.id);
  if ("error" in foto) return { error: foto.error };

  const { data, error } = await supabase
    .from("productos")
    .insert({ ...datos.data, negocio_id: negocio.id, foto_path: foto.path, creado_por: userId })
    .select("id")
    .single();
  if (error) return { error: mensajeError(error) };

  if (stockInicial > 0 && sucursalId) {
    const { error: e } = await supabase.rpc("mover_stock", {
      p_producto_id: data.id,
      p_sucursal_id: sucursalId,
      p_cantidad: stockInicial,
      p_tipo: "inicial",
    });
    if (e) return { error: `Producto creado, pero falló el stock inicial: ${e.message}` };
  }

  revalidatePath("/productos");
  redirect(formData.get("seguir") ? `/productos/nuevo?creado=${Date.now()}` : "/productos");
}

export async function actualizarProducto(id: string, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const datos = leerProducto(formData);
  if (!datos.success) return { error: datos.error.issues[0].message };

  const { supabase, negocio, esAdmin } = await obtenerContexto();
  if (!esAdmin) return { error: SIN_PERMISO };
  const { data: actual } = await supabase.from("productos").select("foto_path").eq("id", id).single();

  const foto = await subirFoto(formData, negocio.id);
  if ("error" in foto) return { error: foto.error };
  const quitarFoto = formData.get("quitar_foto") === "on";

  const cambios: Record<string, unknown> = { ...datos.data };
  if (foto.path) cambios.foto_path = foto.path;
  else if (quitarFoto) cambios.foto_path = null;

  const { error } = await supabase.from("productos").update(cambios).eq("id", id);
  if (error) return { error: mensajeError(error) };

  if ((foto.path || quitarFoto) && actual?.foto_path) {
    await supabase.storage.from("productos").remove([actual.foto_path]);
  }

  revalidatePath("/productos");
  revalidatePath(`/productos/${id}`);
  redirect(`/productos/${id}`);
}

/** Baja lógica: el producto deja de aparecer pero se conserva en ventas pasadas. */
export async function desactivarProducto(id: string) {
  const { supabase } = await requerirAdmin();
  await supabase.from("productos").update({ activo: false }).eq("id", id);
  revalidatePath("/productos");
  redirect("/productos");
}

export async function moverStock(id: string, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const modo = formData.get("modo");
  const valor = numeroDeForm(formData.get("cantidad"));
  const nota = String(formData.get("nota") ?? "").trim() || null;
  if (valor == null || Number.isNaN(valor)) return { error: "Escribe una cantidad" };

  const { supabase, esAdmin, sucursales } = await obtenerContexto();
  const sucursalId = String(formData.get("sucursal_id") ?? "");
  if (!sucursales.some((s) => s.id === sucursalId)) return { error: "Elige una sucursal" };
  let delta = valor;
  let tipo = "entrada";

  if (modo === "entrada") {
    if (valor <= 0) return { error: "La entrada debe ser mayor a cero" };
  } else {
    if (!esAdmin) return { error: "Solo el dueño o un administrador puede corregir el stock" };
    // Corrección: el usuario indica el stock real contado en esa sucursal
    if (valor < 0) return { error: "El stock real no puede ser negativo" };
    const { data } = await supabase
      .from("stock_sucursal")
      .select("stock")
      .eq("producto_id", id)
      .eq("sucursal_id", sucursalId)
      .maybeSingle();
    delta = valor - Number(data?.stock ?? 0);
    tipo = "ajuste";
    if (delta === 0) return { error: "El stock ya es ese valor" };
  }

  const { error } = await supabase.rpc("mover_stock", {
    p_producto_id: id,
    p_sucursal_id: sucursalId,
    p_cantidad: delta,
    p_tipo: tipo,
    p_nota: nota,
  });
  if (error) return { error: error.message };

  revalidatePath(`/productos/${id}`);
  revalidatePath("/productos");
  return { ok: true };
}

export async function transferirStock(id: string, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const origen = String(formData.get("origen") ?? "");
  const destino = String(formData.get("destino") ?? "");
  const cantidad = numeroDeForm(formData.get("cantidad"));
  const nota = String(formData.get("nota") ?? "").trim() || null;
  if (!origen || !destino) return { error: "Elige las sucursales" };
  if (origen === destino) return { error: "Elige dos sucursales distintas" };
  if (cantidad == null || Number.isNaN(cantidad) || cantidad <= 0) return { error: "Escribe una cantidad mayor a cero" };

  const { supabase, esAdmin } = await obtenerContexto();
  if (!esAdmin) return { error: SIN_PERMISO };
  const { error } = await supabase.rpc("transferir_stock", {
    p_producto_id: id,
    p_origen_id: origen,
    p_destino_id: destino,
    p_cantidad: cantidad,
    p_nota: nota,
  });
  if (error) return { error: error.message };

  revalidatePath(`/productos/${id}`);
  revalidatePath("/productos");
  return { ok: true };
}

/** Asigna (o quita, con null) la etiqueta QR leída de una foto, sin pasar por el formulario completo. */
export async function asignarQr(id: string, codigo: string | null): Promise<EstadoForm> {
  const valor = codigo?.trim() || null;
  if (valor && valor.length > 500) return { error: "Ese QR tiene demasiado texto" };
  const { supabase, esAdmin } = await obtenerContexto();
  if (!esAdmin) return { error: SIN_PERMISO };
  const { error } = await supabase.from("productos").update({ codigo_qr: valor }).eq("id", id);
  if (error) return { error: mensajeError(error) };
  revalidatePath(`/productos/${id}`);
  return { ok: true };
}
