"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { obtenerContexto } from "@/lib/contexto";
import { i18nAccion } from "@/i18n/servidor";
import { traducirErrorBd } from "@/i18n/diccionarios";

export type ResultadoVenta = { ok: true; ventaId: string } | { ok: false; error: string };

type EntradaVenta = {
  items: { producto_id: string; cantidad: number; precio_unitario?: number }[];
  nota?: string;
};

/**
 * Registra una venta. La lógica atómica (stock, movimientos, totales) vive en la
 * función SQL `registrar_venta`; el asistente de voz usa esa misma función.
 */
export async function registrarVenta(entrada: EntradaVenta): Promise<ResultadoVenta> {
  const { t } = await i18nAccion();
  const esquemaVenta = z.object({
    items: z
      .array(
        z.object({
          producto_id: z.uuid(),
          cantidad: z.number().positive(t.ventas.cantidadMayorCero),
          precio_unitario: z.number().min(0).optional(),
        }),
      )
      .min(1, t.ventas.agregaUnProducto)
      .max(100),
    nota: z.string().trim().max(300).optional(),
  });
  const datos = esquemaVenta.safeParse(entrada);
  if (!datos.success) return { ok: false, error: datos.error.issues[0].message };

  const { supabase, sucursal } = await obtenerContexto();
  if (!sucursal) return { ok: false, error: t.ventas.eligeSucursal };
  const { data, error } = await supabase.rpc("registrar_venta", {
    p_sucursal_id: sucursal.id,
    p_items: datos.data.items,
    p_nota: datos.data.nota || null,
    p_origen: "manual",
  });
  if (error) return { ok: false, error: traducirErrorBd(error.message, t) };

  revalidatePath("/ventas");
  revalidatePath("/productos");
  revalidatePath("/");
  return { ok: true, ventaId: data as string };
}

export async function anularVenta(id: string): Promise<{ error?: string }> {
  const [{ supabase }, { t }] = await Promise.all([obtenerContexto(), i18nAccion()]);
  const { error } = await supabase.rpc("anular_venta", { p_venta_id: id });
  if (error) return { error: traducirErrorBd(error.message, t) };

  revalidatePath(`/ventas/${id}`);
  revalidatePath("/ventas");
  revalidatePath("/productos");
  revalidatePath("/");
  return {};
}
