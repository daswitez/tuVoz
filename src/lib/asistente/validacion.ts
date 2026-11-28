import "server-only";
import { z } from "zod";
import type { Content } from "@google/genai";
import { LIMITES } from "./limites";
import type { Propuesta } from "./tipos";

/*
 * Todo lo que llega del navegador se trata como no confiable: el historial del chat
 * y la propuesta pendiente viajan por el cliente, así que se validan antes de
 * mandarlos al modelo o de ejecutar algo. (Igual, la última palabra la tienen las
 * funciones SQL y Row Level Security: esto evita errores raros y gasto inflado.)
 */

const uuid = z.uuid();
const nombre = z.string().max(200);
const nota = z.string().max(300).nullish();
const cantidad = z.number().positive().max(1_000_000);
const monto = z.number().min(0).max(1_000_000_000);
const sucursal = z.object({ id: uuid, nombre });
const productoRef = z.object({ id: uuid, nombre, unidad: z.string().max(20) });

const esquemaPropuesta = z.discriminatedUnion("tipo", [
  z.object({
    tipo: z.literal("venta"),
    sucursal,
    items: z
      .array(
        z.object({
          producto_id: uuid,
          nombre,
          unidad: z.string().max(20),
          cantidad,
          precio_unitario: monto,
          subtotal: monto,
        }),
      )
      .min(1)
      .max(100),
    total: monto,
    nota,
  }),
  z.object({ tipo: z.literal("traspaso"), producto: productoRef, cantidad, origen: sucursal, destino: sucursal, nota }),
  z.object({ tipo: z.literal("entrada"), producto: productoRef, cantidad, sucursal, nota }),
  z.object({
    tipo: z.literal("producto"),
    nombre: z.string().min(1).max(120),
    unidad: z.string().min(1).max(20),
    precio_venta: monto,
    precio_costo: monto.nullable(),
    categoria: z.object({ id: uuid, nombre }).nullable(),
    stock_inicial: z.number().min(0).max(1_000_000),
    stock_minimo: z.number().min(0).max(1_000_000),
    alias: z.array(z.string().max(60)).max(10),
    sucursal: sucursal.nullable(),
  }),
  z.object({
    tipo: z.literal("anulacion"),
    venta: z.object({ id: uuid, total: monto, fecha: z.string().max(40), resumen: z.string().max(2000) }),
  }),
]);

/** Devuelve la propuesta si tiene la forma correcta, o null. */
export function propuestaValida(p: unknown): Propuesta | null {
  if (p == null) return null;
  const r = esquemaPropuesta.safeParse(p);
  return r.success ? (r.data as Propuesta) : null;
}

const objeto = z.record(z.string(), z.unknown());
const parte = z
  .object({
    text: z.string().max(8_000).optional(),
    thoughtSignature: z.string().max(50_000).optional(),
    functionCall: z.object({ id: z.string().max(100).optional(), name: z.string().max(60), args: objeto.optional() }).optional(),
    functionResponse: z
      .object({ id: z.string().max(100).optional(), name: z.string().max(60), response: objeto.optional() })
      .optional(),
  })
  .strip();
const turno = z.object({ role: z.enum(["user", "model"]), parts: z.array(parte).min(1).max(20) }).strip();

/**
 * Historial que manda el cliente: se queda solo con turnos y partes conocidos
 * (texto, llamadas y respuestas de herramientas), y lo recorta si viene demasiado grande.
 */
export function historialValido(h: unknown): Content[] {
  if (!Array.isArray(h)) return [];
  const turnos: Content[] = [];
  for (const t of h.slice(-LIMITES.mensajesHistorial * 3)) {
    const r = turno.safeParse(t);
    if (r.success) turnos.push(r.data as Content);
  }
  // Tope de tamaño total: se descartan los turnos más viejos.
  while (turnos.length && JSON.stringify(turnos).length > LIMITES.caracteresHistorial * 4) turnos.shift();
  return turnos;
}
