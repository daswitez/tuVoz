import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/*
 * Límites anti-abuso del asistente. Holgados para un comercio real (nadie
 * escribe 30 mensajes por minuto atendiendo el mostrador), pero cortan scripts
 * y loops que podrían generar un gasto grande en Gemini.
 * Se pueden ajustar con variables de entorno sin tocar código.
 */

const deEntorno = (nombre: string, porDefecto: number) => {
  const v = Number(process.env[nombre]);
  return Number.isFinite(v) && v > 0 ? v : porDefecto;
};

export const LIMITES = {
  /** Caracteres por mensaje escrito. */
  caracteresMensaje: 500,
  /** Mensajes previos que se mandan al modelo como contexto. */
  mensajesHistorial: 40,
  /** Tope de caracteres de todo el historial (evita que el cliente mande un historial gigante). */
  caracteresHistorial: 40_000,
  /** Respuesta máxima del modelo en el chat (tokens): breve y barata. */
  tokensRespuesta: 800,

  /** Ventanas por usuario: [cantidad, segundos]. */
  chatRafaga: [deEntorno("IA_CHAT_POR_MINUTO", 20), 60],
  chatDia: [deEntorno("IA_CHAT_POR_DIA", 400), 60 * 60 * 24],
  vozRafaga: [deEntorno("IA_VOZ_POR_10_MIN", 10), 600],
  vozDia: [deEntorno("IA_VOZ_POR_DIA", 60), 60 * 60 * 24],
  /** Herramientas pedidas desde la sesión de voz (llegan desde el navegador). */
  herramientasRafaga: [deEntorno("IA_HERRAMIENTAS_POR_MINUTO", 90), 60],
} as const satisfies Record<string, number | readonly [number, number]>;

type Ventana = readonly [number, number];
export type ResultadoLimite = { ok: true } | { ok: false; reintentarEn: number };

// Respaldo en memoria por si la migración 0007 todavía no se ejecutó.
// Solo limita dentro de una instancia del servidor: sirve, pero es más débil.
const memoria = new Map<string, number[]>();
let avisoMostrado = false;

function consumirEnMemoria(clave: string, [limite, segundos]: Ventana): number {
  const ahora = Date.now();
  const recientes = (memoria.get(clave) ?? []).filter((t) => ahora - t < segundos * 1000);
  recientes.push(ahora);
  memoria.set(clave, recientes);
  if (memoria.size > 10_000) memoria.clear();
  return recientes.length <= limite ? 0 : Math.ceil((recientes[0] + segundos * 1000 - ahora) / 1000);
}

async function consumir(supabase: SupabaseClient, userId: string, tipo: string, ventana: Ventana): Promise<number> {
  const { data, error } = await supabase.rpc("consumir_limite_asistente", {
    p_tipo: tipo,
    p_limite: ventana[0],
    p_ventana_segundos: ventana[1],
  });
  if (!error) return Number(data) || 0;
  if (!avisoMostrado) {
    avisoMostrado = true;
    console.warn("[asistente] límite en memoria (falta la migración 0007_limite_asistente.sql):", error.message);
  }
  return consumirEnMemoria(`${userId}:${tipo}`, ventana);
}

/** Cuenta un uso en todas las ventanas indicadas; si alguna se pasó, devuelve cuánto esperar. */
export async function consumirLimite(
  supabase: SupabaseClient,
  userId: string,
  ventanas: Record<string, Ventana>,
): Promise<ResultadoLimite> {
  const esperas = await Promise.all(Object.entries(ventanas).map(([tipo, v]) => consumir(supabase, userId, tipo, v)));
  const espera = Math.max(0, ...esperas);
  return espera > 0 ? { ok: false, reintentarEn: espera } : { ok: true };
}
