"use client";

import { GoogleGenAI, Modality, type LiveServerMessage, type Session } from "@google/genai";
import { crearSesionVoz } from "@/lib/asistente/acciones";

export type CallbacksVoz = {
  /** Fragmento de lo que va diciendo el usuario (transcripción en tiempo real). */
  alHablarUsuario: (fragmento: string) => void;
  /** Fragmento de lo que va diciendo el asistente. */
  alHablarAsistente: (fragmento: string) => void;
  /** Terminó un turno del asistente. */
  alTerminarTurno: () => void;
  /** El asistente pidió ejecutar una herramienta; devuelve la respuesta para el modelo. */
  alLlamarHerramienta: (nombre: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  alCambiarEstado: (estado: "conectando" | "escuchando" | "hablando" | "cerrada") => void;
  alError: (mensaje: string) => void;
};

export type ControlVoz = {
  detener: () => void;
  /** Envía texto a la sesión (p. ej. "Confirmé con el botón"). */
  enviarTexto: (texto: string) => void;
};

// Captura el micrófono en Float32 y lo pasa al hilo principal.
const WORKLET = `
class Captura extends AudioWorkletProcessor {
  process(inputs) {
    const canal = inputs[0] && inputs[0][0];
    if (canal) this.port.postMessage(canal.slice(0));
    return true;
  }
}
registerProcessor("captura", Captura);
`;

function float32APcm16Base64(muestras: Float32Array) {
  const buffer = new ArrayBuffer(muestras.length * 2);
  const vista = new DataView(buffer);
  for (let i = 0; i < muestras.length; i++) {
    const s = Math.max(-1, Math.min(1, muestras[i]));
    vista.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  let binario = "";
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binario);
}

function base64APcmFloat32(b64: string) {
  const binario = atob(b64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  const vista = new DataView(bytes.buffer);
  const muestras = new Float32Array(bytes.length / 2);
  for (let i = 0; i < muestras.length; i++) muestras[i] = vista.getInt16(i * 2, true) / 0x8000;
  return muestras;
}

/** Abre una sesión de voz en tiempo real con Gemini Live. */
export async function iniciarVoz(cb: CallbacksVoz): Promise<ControlVoz> {
  cb.alCambiarEstado("conectando");

  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Este navegador no permite usar el micrófono (en el celular hace falta HTTPS).");
  }

  const sesionServidor = await crearSesionVoz();
  if (!sesionServidor.ok) throw new Error(sesionServidor.error);

  const microfono = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });

  // Entrada: se usa la frecuencia nativa del dispositivo y se la informa a Gemini (él re-muestrea).
  const ctxEntrada = new AudioContext();
  // Salida: Gemini responde en PCM 16 bits a 24 kHz.
  const ctxSalida = new AudioContext({ sampleRate: 24000 });
  const fuentesSonando = new Set<AudioBufferSourceNode>();
  let proximoInicio = 0;
  let cerrada = false;

  function detenerReproduccion() {
    fuentesSonando.forEach((f) => {
      try {
        f.stop();
      } catch {}
    });
    fuentesSonando.clear();
    proximoInicio = 0;
  }

  function reproducir(b64: string) {
    const muestras = base64APcmFloat32(b64);
    const buffer = ctxSalida.createBuffer(1, muestras.length, 24000);
    buffer.copyToChannel(muestras, 0);
    const fuente = ctxSalida.createBufferSource();
    fuente.buffer = buffer;
    fuente.connect(ctxSalida.destination);
    const inicio = Math.max(proximoInicio, ctxSalida.currentTime + 0.02);
    fuente.start(inicio);
    proximoInicio = inicio + buffer.duration;
    fuentesSonando.add(fuente);
    cb.alCambiarEstado("hablando");
    fuente.onended = () => {
      fuentesSonando.delete(fuente);
      if (!fuentesSonando.size && !cerrada) cb.alCambiarEstado("escuchando");
    };
  }

  const ai = new GoogleGenAI({ apiKey: sesionServidor.token, httpOptions: { apiVersion: sesionServidor.apiVersion } });

  let sesion: Session | null = null;

  async function atenderHerramientas(msg: LiveServerMessage) {
    const llamadas = msg.toolCall?.functionCalls ?? [];
    const respuestas = [];
    for (const llamada of llamadas) {
      let response: Record<string, unknown>;
      try {
        response = await cb.alLlamarHerramienta(llamada.name ?? "", llamada.args ?? {});
      } catch {
        response = { error: "Falló la herramienta" };
      }
      respuestas.push({ id: llamada.id, name: llamada.name, response });
    }
    if (respuestas.length && !cerrada) sesion?.sendToolResponse({ functionResponses: respuestas });
  }

  sesion = await ai.live.connect({
    model: sesionServidor.modelo,
    config: {
      responseModalities: [Modality.AUDIO],
      inputAudioTranscription: {},
      outputAudioTranscription: {},
    },
    callbacks: {
      onopen: () => cb.alCambiarEstado("escuchando"),
      onmessage: (msg: LiveServerMessage) => {
        const contenido = msg.serverContent;
        if (contenido?.interrupted) detenerReproduccion();
        if (contenido?.inputTranscription?.text) cb.alHablarUsuario(contenido.inputTranscription.text);
        if (contenido?.outputTranscription?.text) cb.alHablarAsistente(contenido.outputTranscription.text);
        for (const parte of contenido?.modelTurn?.parts ?? []) {
          if (parte.inlineData?.data && parte.inlineData.mimeType?.startsWith("audio/")) reproducir(parte.inlineData.data);
        }
        if (contenido?.turnComplete) cb.alTerminarTurno();
        if (msg.toolCall) void atenderHerramientas(msg);
      },
      onerror: (e: ErrorEvent) => {
        console.error("[voz]", e);
        cb.alError("Se cortó la conexión de voz.");
      },
      onclose: (e: CloseEvent) => {
        if (!cerrada) {
          if (e.reason) console.warn("[voz] cerrada:", e.code, e.reason);
          limpiar();
        }
      },
    },
  });

  // Micrófono → bloques de ~100 ms → Gemini
  const urlWorklet = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
  await ctxEntrada.audioWorklet.addModule(urlWorklet);
  URL.revokeObjectURL(urlWorklet);
  const fuenteMic = ctxEntrada.createMediaStreamSource(microfono);
  const captura = new AudioWorkletNode(ctxEntrada, "captura");
  const tamBloque = Math.round(ctxEntrada.sampleRate / 10);
  let acumulado = new Float32Array(0);
  const mime = `audio/pcm;rate=${ctxEntrada.sampleRate}`;

  captura.port.onmessage = (ev: MessageEvent<Float32Array>) => {
    if (cerrada) return;
    const nuevo = new Float32Array(acumulado.length + ev.data.length);
    nuevo.set(acumulado);
    nuevo.set(ev.data, acumulado.length);
    acumulado = nuevo;
    while (acumulado.length >= tamBloque) {
      const bloque = acumulado.slice(0, tamBloque);
      acumulado = acumulado.slice(tamBloque);
      sesion?.sendRealtimeInput({ audio: { data: float32APcm16Base64(bloque), mimeType: mime } });
    }
  };
  fuenteMic.connect(captura);

  function limpiar() {
    if (cerrada) return;
    cerrada = true;
    detenerReproduccion();
    captura.port.onmessage = null;
    try {
      fuenteMic.disconnect();
      captura.disconnect();
    } catch {}
    microfono.getTracks().forEach((t) => t.stop());
    void ctxEntrada.close();
    void ctxSalida.close();
    try {
      sesion?.close();
    } catch {}
    cb.alCambiarEstado("cerrada");
  }

  return {
    detener: limpiar,
    enviarTexto: (texto: string) => {
      if (!cerrada) sesion?.sendClientContent({ turns: [{ role: "user", parts: [{ text: texto }] }], turnComplete: true });
    },
  };
}
