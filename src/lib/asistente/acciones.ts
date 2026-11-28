"use server";

import { revalidatePath } from "next/cache";
import { GoogleGenAI, Modality, type Content, type Part } from "@google/genai";
import { obtenerContexto } from "@/lib/contexto";
import { DECLARACIONES, ejecutarHerramienta, ejecutarPropuesta, instrucciones } from "./herramientas";
import { i18nAccion } from "@/i18n/servidor";
import type { Diccionario } from "@/i18n/diccionarios";
import { LIMITES, consumirLimite } from "./limites";
import { historialValido, propuestaValida } from "./validacion";
import type { Ejecutada, Origen, Propuesta, QrProducto, ResultadoHerramienta } from "./tipos";

const MODELO_TEXTO = process.env.GEMINI_MODELO_TEXTO || "gemini-3.5-flash-lite";
const MODELO_VOZ = process.env.GEMINI_MODELO_VOZ || "gemini-3.8-live";
const MAX_PASOS = 6;
const NOMBRES_HERRAMIENTAS = new Set(DECLARACIONES.map((d) => d.name));

export type Evento =
  | { tipo: "texto"; texto: string }
  | { tipo: "propuesta"; propuesta: Propuesta }
  | { tipo: "ejecutada"; ejecutada: Ejecutada }
  | { tipo: "opciones"; opciones: { id: string; texto: string }[] }
  | { tipo: "qr"; qr: QrProducto[] | null }
  | { tipo: "error"; texto: string };

function clienteGemini(apiVersion?: string) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Falta GEMINI_API_KEY en el servidor");
  return new GoogleGenAI({ apiKey, ...(apiVersion ? { httpOptions: { apiVersion } } : {}) });
}

function mensajeDeError(e: unknown, t: Diccionario) {
  const texto = e instanceof Error ? e.message : String(e);
  if (texto.includes("GEMINI_API_KEY")) return t.asistente.noConfigurado;
  if (texto.includes("429") || /quota|rate/i.test(texto)) return t.asistente.limiteGemini;
  return t.asistente.noPude;
}

/** Recorta el historial sin dejar respuestas de herramientas huérfanas al inicio. */
function recortar(historial: Content[]) {
  let h = historial;
  while (h.length > LIMITES.mensajesHistorial) {
    h = h.slice(1);
    while (h.length && !(h[0].role === "user" && h[0].parts?.some((p) => p.text))) h = h.slice(1);
  }
  return h;
}

/**
 * Chat por texto. El cliente guarda el historial (formato de Gemini) y la propuesta pendiente;
 * acá se corre el ciclo modelo → herramientas → modelo hasta obtener una respuesta.
 */
export async function conversar(
  historialCliente: Content[],
  mensajeCliente: string,
  pendienteCliente: Propuesta | null,
): Promise<{ historial: Content[]; eventos: Evento[]; pendiente: Propuesta | null }> {
  const eventos: Evento[] = [];
  const { t, idioma } = await i18nAccion();
  const historial = historialValido(historialCliente);
  let pendiente = propuestaValida(pendienteCliente);
  const mensaje = typeof mensajeCliente === "string" ? mensajeCliente.trim() : "";

  if (!mensaje) return { historial, eventos, pendiente };
  if (mensaje.length > LIMITES.caracteresMensaje) {
    return { historial, eventos: [{ tipo: "error", texto: t.asistente.mensajeLargo(LIMITES.caracteresMensaje) }], pendiente };
  }

  let contents: Content[] = [...historial, { role: "user", parts: [{ text: mensaje }] }];

  try {
    const ctx = await obtenerContexto();
    const limite = await consumirLimite(ctx.supabase, ctx.userId, { chatmin: LIMITES.chatRafaga, chatdia: LIMITES.chatDia });
    if (!limite.ok) {
      return { historial, eventos: [{ tipo: "error", texto: t.asistente.demasiadasPeticiones(limite.reintentarEn) }], pendiente };
    }

    const ai = clienteGemini();
    let huboCambios = false;

    for (let paso = 0; paso < MAX_PASOS; paso++) {
      const res = await ai.models.generateContent({
        model: MODELO_TEXTO,
        contents,
        config: {
          systemInstruction: instrucciones(ctx, "chat", idioma),
          tools: [{ functionDeclarations: DECLARACIONES }],
          temperature: 0.3,
          maxOutputTokens: LIMITES.tokensRespuesta,
        },
      });

      const contenido = res.candidates?.[0]?.content;
      if (!contenido) break;
      contents.push(contenido);

      const llamadas = res.functionCalls ?? [];
      if (!llamadas.length) {
        const texto = res.text?.trim();
        if (texto) eventos.push({ tipo: "texto", texto });
        break;
      }

      const respuestas: Part[] = [];
      for (const llamada of llamadas.slice(0, 6)) {
        const r = await ejecutarHerramienta(llamada.name ?? "", llamada.args ?? {}, pendiente, "chat");
        if (r.pendiente !== undefined) {
          pendiente = r.pendiente;
          if (r.pendiente) eventos.push({ tipo: "propuesta", propuesta: r.pendiente });
        }
        if (r.ejecutada) {
          eventos.push({ tipo: "ejecutada", ejecutada: r.ejecutada });
          huboCambios ||= r.ejecutada.ok;
        }
        if (r.opciones) eventos.push({ tipo: "opciones", opciones: r.opciones });
        if (r.qr !== undefined) eventos.push({ tipo: "qr", qr: r.qr });
        respuestas.push({ functionResponse: { id: llamada.id, name: llamada.name, response: r.respuesta } });
      }
      contents.push({ role: "user", parts: respuestas });
    }

    if (huboCambios) revalidatePath("/", "layout");
  } catch (e) {
    console.error("[asistente] conversar", e);
    eventos.push({ tipo: "error", texto: mensajeDeError(e, t) });
    // No guardamos el turno fallido en el historial
    contents = historial;
  }

  return { historial: recortar(contents), eventos, pendiente };
}

/** Herramientas para la sesión de voz (las llamadas llegan al navegador desde Gemini Live). */
export async function usarHerramienta(
  nombre: string,
  args: Record<string, unknown>,
  pendienteCliente: Propuesta | null,
): Promise<ResultadoHerramienta> {
  if (!NOMBRES_HERRAMIENTAS.has(nombre) || typeof args !== "object" || args == null || JSON.stringify(args).length > 10_000) {
    return { respuesta: { error: "Herramienta o argumentos inválidos" } };
  }
  const [ctx, { t }] = await Promise.all([obtenerContexto(), i18nAccion()]);
  const limite = await consumirLimite(ctx.supabase, ctx.userId, { herramientas: LIMITES.herramientasRafaga });
  if (!limite.ok) return { respuesta: { error: t.asistente.demasiadasPeticiones(limite.reintentarEn) } };

  const r = await ejecutarHerramienta(nombre, args, propuestaValida(pendienteCliente), "voz");
  if (r.ejecutada?.ok) revalidatePath("/", "layout");
  return r;
}

/** Confirmación tocando el botón de la tarjeta (sin pasar por el modelo). */
export async function confirmarPropuesta(propuestaCliente: Propuesta, origen: Origen): Promise<Ejecutada> {
  const [ctx, { t }] = await Promise.all([obtenerContexto(), i18nAccion()]);
  const propuesta = propuestaValida(propuestaCliente);
  if (!propuesta) return { ok: false, mensaje: t.comun.datosInvalidos };
  const limite = await consumirLimite(ctx.supabase, ctx.userId, { herramientas: LIMITES.herramientasRafaga });
  if (!limite.ok) return { ok: false, mensaje: t.asistente.demasiadasPeticiones(limite.reintentarEn) };

  const r = await ejecutarPropuesta(propuesta, origen === "voz" ? "voz" : "chat");
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

/**
 * Crea un token efímero para que el navegador hable directo con Gemini Live sin exponer la API key.
 * El token deja fijas la configuración y las herramientas: el navegador no puede cambiarlas.
 */
export async function crearSesionVoz(): Promise<
  { ok: true; token: string; modelo: string; apiVersion: string } | { ok: false; error: string }
> {
  const { t, idioma } = await i18nAccion();
  try {
    const ctx = await obtenerContexto();
    const limite = await consumirLimite(ctx.supabase, ctx.userId, { vozmin: LIMITES.vozRafaga, vozdia: LIMITES.vozDia });
    if (!limite.ok) return { ok: false, error: t.asistente.demasiadasPeticiones(limite.reintentarEn) };

    const ahora = Date.now();
    const config = {
      config: {
        uses: 1,
        // Un solo uso: 2 minutos para abrir la sesión y 30 como máximo de conversación.
        expireTime: new Date(ahora + 30 * 60 * 1000).toISOString(),
        newSessionExpireTime: new Date(ahora + 2 * 60 * 1000).toISOString(),
        liveConnectConstraints: {
          model: MODELO_VOZ,
          config: {
            responseModalities: [Modality.AUDIO],
            systemInstruction: instrucciones(ctx, "voz", idioma),
            tools: [{ functionDeclarations: DECLARACIONES }],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
          },
        },
      },
    };

    // La documentación actual indica v1beta; versiones previas usaban v1alpha.
    for (const apiVersion of ["v1beta", "v1alpha"]) {
      try {
        const token = await clienteGemini(apiVersion).authTokens.create(config);
        if (token.name) return { ok: true, token: token.name, modelo: MODELO_VOZ, apiVersion };
      } catch (e) {
        console.error(`[asistente] token ${apiVersion}`, e);
      }
    }
    return { ok: false, error: t.asistente.noPudeVoz };
  } catch (e) {
    return { ok: false, error: mensajeDeError(e, t) };
  }
}
