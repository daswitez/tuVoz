"use client";

import { useEffect, useRef } from "react";
import clsx from "clsx";
import { Loader2, MessageSquareText, PhoneOff } from "lucide-react";
import { useI18n } from "@/i18n/cliente";

type Niveles = () => { entrada: number; salida: number };

/** Ondas animadas: reaccionan al volumen del micrófono (amarillo) y de la voz del asistente (lila). */
function Ondas({ niveles, activa }: { niveles: Niveles | null; activa: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;

    let frame = 0;
    let t = 0;
    let entrada = 0;
    let salida = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    function dibujar() {
      const { width, height } = c!.getBoundingClientRect();
      if (c!.width !== width * dpr || c!.height !== height * dpr) {
        c!.width = width * dpr;
        c!.height = height * dpr;
      }
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.clearRect(0, 0, width, height);

      const n = activa && niveles ? niveles() : { entrada: 0, salida: 0 };
      // Suavizado: sube rápido, baja lento
      entrada += (n.entrada - entrada) * (n.entrada > entrada ? 0.5 : 0.08);
      salida += (n.salida - salida) * (n.salida > salida ? 0.5 : 0.08);
      t += 0.035;

      const medio = height / 2;
      const base = 0.06; // respiración en reposo
      const capas = [
        { color: "rgba(169,171,245,", amp: salida, vel: 1.0, frec: 1.6, desfase: 0 },
        { color: "rgba(169,171,245,", amp: salida * 0.7, vel: 1.4, frec: 2.3, desfase: 2 },
        { color: "rgba(244,217,140,", amp: entrada, vel: 1.2, frec: 1.9, desfase: 1 },
        { color: "rgba(244,217,140,", amp: entrada * 0.6, vel: 1.7, frec: 2.8, desfase: 3 },
        { color: "rgba(255,255,255,", amp: base, vel: 0.6, frec: 1.2, desfase: 4 },
      ];

      for (const capa of capas) {
        const amplitud = (base + capa.amp) * height * 0.38;
        ctx!.beginPath();
        for (let x = 0; x <= width; x += 3) {
          const p = x / width;
          // Envolvente: las ondas se apagan en los bordes
          const envolvente = Math.sin(Math.PI * p) ** 2;
          const y = medio + Math.sin(p * Math.PI * 2 * capa.frec + t * capa.vel * 3 + capa.desfase) * amplitud * envolvente;
          if (x === 0) ctx!.moveTo(x, y);
          else ctx!.lineTo(x, y);
        }
        ctx!.strokeStyle = `${capa.color}${capa.color.startsWith("rgba(255") ? 0.25 : 0.85})`;
        ctx!.lineWidth = 2.5;
        ctx!.shadowColor = `${capa.color}0.6)`;
        ctx!.shadowBlur = 12;
        ctx!.stroke();
      }
      frame = requestAnimationFrame(dibujar);
    }
    frame = requestAnimationFrame(dibujar);
    return () => cancelAnimationFrame(frame);
  }, [niveles, activa]);

  return <canvas ref={canvas} className="h-40 w-full" aria-hidden />;
}

export function ModoVoz({
  estado,
  niveles,
  dichoUsuario,
  dichoAsistente,
  usuarioHablando,
  children,
  onTerminar,
  onVerChat,
}: {
  estado: "conectando" | "escuchando" | "hablando";
  niveles: Niveles | null;
  dichoUsuario: string;
  dichoAsistente: string;
  usuarioHablando: boolean;
  /** Tarjeta de confirmación u opciones pendientes. */
  children?: React.ReactNode;
  onTerminar: () => void;
  onVerChat: () => void;
}) {
  const { t } = useI18n();
  const textoEstado =
    estado === "conectando"
      ? t.asistente.conectando
      : estado === "hablando"
        ? t.asistente.respondiendo
        : usuarioHablando
          ? t.asistente.teEscuchoCorto
          : t.asistente.hablaCuando;

  return (
    <div role="dialog" aria-label={t.asistente.modoVoz} className="fixed inset-0 z-50 flex flex-col bg-oscuro text-white">
      <div className="flex items-center justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <p className="flex items-center gap-2 text-sm text-white/60">
          <span className={clsx("size-2 rounded-full", estado === "conectando" ? "bg-white/40" : "animate-pulse bg-miel")} />
          {textoEstado}
        </p>
        <button onClick={onVerChat} className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs hover:bg-white/15">
          <MessageSquareText className="size-3.5" /> {t.asistente.verChat}
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 px-6">
        {/* Lo que dice el usuario */}
        <p
          className={clsx(
            "max-w-xl text-center text-2xl font-medium leading-snug transition-opacity sm:text-3xl",
            dichoUsuario ? "opacity-100" : "opacity-40",
          )}
        >
          {dichoUsuario || (estado === "conectando" ? "" : t.asistente.ejemploVoz)}
        </p>

        <div className="relative w-full max-w-2xl">
          {estado === "conectando" && (
            <Loader2 className="absolute left-1/2 top-1/2 size-8 -translate-x-1/2 -translate-y-1/2 animate-spin text-white/50" />
          )}
          <Ondas niveles={niveles} activa={estado !== "conectando"} />
        </div>

        {/* Lo que responde el asistente */}
        <p className="max-w-xl text-center text-base leading-relaxed text-lavanda sm:text-lg">{dichoAsistente}</p>

        {children && <div className="w-full max-w-sm text-tinta">{children}</div>}
      </div>

      <div className="flex justify-center pb-[max(2rem,env(safe-area-inset-bottom))] pt-4">
        <button
          onClick={onTerminar}
          aria-label={t.asistente.terminarVoz}
          className="grid size-16 place-items-center rounded-full bg-peligro text-white shadow-lg transition hover:scale-105"
        >
          <PhoneOff className="size-6" />
        </button>
      </div>
    </div>
  );
}
