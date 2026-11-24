"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { obtenerContexto } from "@/lib/contexto";

const esquemaVenta = z.object({
  items: z
    .array(
      z.object({
        producto_id: z.uuid(),
        cantidad: z.number().positive("La cantidad debe ser mayor a cero"),
        precio_unitario: z.number().min(0).optional(),
      }),
    )
    .min(1, "Agrega al menos un producto"),
  nota: z.string().trim().max(300).optional(),
});

export type ResultadoVenta = { ok: true; ventaId: string } | { ok: false; error: string };

/**
 * Registra una venta. La lógica atómica (stock, movimientos, totales) vive en la
 * función SQL `registrar_venta`; el asistente de voz usará esta misma acción.
 */
export async function registrarVenta(entrada: z.input<typeof esquemaVenta>): Promise<ResultadoVenta> {
  const datos = esquemaVenta.safeParse(entrada);
  if (!datos.success) return { ok: false, error: datos.error.issues[0].message };

  const { supabase, sucursal } = await obtenerContexto();
  if (!sucursal) return { ok: false, error: "Elige en qué sucursal se hace la venta" };
  const { data, error } = await supabase.rpc("registrar_venta", {
    p_sucursal_id: sucursal.id,
    p_items: datos.data.items,
    p_nota: datos.data.nota || null,
    p_origen: "manual",
  });
  if (error) return { ok: false, error: error.message };

  revalidatePath("/ventas");
  revalidatePath("/productos");
  revalidatePath("/");
  return { ok: true, ventaId: data as string };
}

export async function anularVenta(id: string): Promise<{ error?: string }> {
  const { supabase } = await obtenerContexto();
  const { error } = await supabase.rpc("anular_venta", { p_venta_id: id });
  if (error) return { error: error.message };

  revalidatePath(`/ventas/${id}`);
  revalidatePath("/ventas");
  revalidatePath("/productos");
  revalidatePath("/");
  return {};
}
