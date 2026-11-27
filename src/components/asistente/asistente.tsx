"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import clsx from "clsx";
import type { Content } from "@google/genai";
import { ArrowRightLeft, AudioLines, Check, Loader2, Mic, MicOff, Package, PackagePlus, Receipt, Send, Sparkles, Undo2, X } from "lucide-react";
import { confirmarPropuesta, conversar, usarHerramienta, type Evento } from "@/lib/asistente/acciones";
import type { Ejecutada, Origen, Propuesta, QrProducto } from "@/lib/asistente/tipos";
import { PanelQr } from "@/components/qr/panel-qr";
import { cantidad as fmtCantidad } from "@/lib/formato";
import { iniciarVoz, type ControlVoz } from "./voz";
import { ModoVoz } from "./modo-voz";

export const EVENTO_ABRIR = "abrir-asistente";

type Mensaje =
  | { id: number; tipo: "usuario" | "asistente"; texto: string; enCurso?: boolean }
  | { id: number; tipo: "propuesta"; propuesta: Propuesta; estado: "pendiente" | "confirmada" | "cancelada" }
  | { id: number; tipo: "ejecutada"; ejecutada: Ejecutada }
  | { id: number; tipo: "opciones"; opciones: { id: string; texto: string }[]; usada?: boolean }
  | { id: number; tipo: "error"; texto: string };

type SinId<T> = T extends unknown ? Omit<T, "id"> : never;
type NuevoMensaje = SinId<Mensaje>;

type MensajeTexto = Extract<Mensaje, { tipo: "usuario" | "asistente" }>;

type EstadoVoz = "apagada" | "conectando" | "escuchando" | "hablando";

const SUGERENCIAS = [
  "¿Cuánto vendí hoy?",
  "Registra una venta de 2 …",
  "¿Qué productos tienen poco stock?",
  "Llegaron 10 de …",
  "Crea un producto …",
];

let siguienteId = 1;
const nuevoId = () => siguienteId++;

function formatoMoneda(v: number) {
  return new Intl.NumberFormat("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
}

/** Botón flotante (escritorio). En el celular lo abre el botón central de la barra inferior. */
export function Asistente() {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState("");
  const [pensando, iniciarPensar] = useTransition();
  const [estadoVoz, setEstadoVoz] = useState<EstadoVoz>("apagada");
  const [vozMinimizada, setVozMinimizada] = useState(false);
  const [niveles, setNiveles] = useState<ControlVoz["niveles"] | null>(null);
  // QR de los productos de la venta: queda visible hasta que lo cierren o pidan otra cosa.
  const [qrVisible, setQrVisible] = useState<QrProducto[]>([]);

  const historial = useRef<Content[]>([]);
  const pendiente = useRef<Propuesta | null>(null);
  const voz = useRef<ControlVoz | null>(null);
  const fin = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const abrir = () => setAbierto(true);
    window.addEventListener(EVENTO_ABRIR, abrir);
    return () => window.removeEventListener(EVENTO_ABRIR, abrir);
  }, []);

  useEffect(() => {
    fin.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [mensajes, pensando]);

  // Al cerrar el panel o desmontar, cortar la voz.
  useEffect(() => {
    if (!abierto) voz.current?.detener();
  }, [abierto]);
  useEffect(() => () => voz.current?.detener(), []);

  const agregar = useCallback((m: NuevoMensaje) => {
    setMensajes((ms) => [...ms, { ...m, id: nuevoId() } as Mensaje]);
  }, []);

  /** Marca la tarjeta pendiente como confirmada/cancelada. */
  const cerrarPropuesta = useCallback((estado: "confirmada" | "cancelada") => {
    setMensajes((ms) => ms.map((m) => (m.tipo === "propuesta" && m.estado === "pendiente" ? { ...m, estado } : m)));
  }, []);

  /** Aplica a la UI los eventos que devuelven las herramientas. */
  const aplicarEventos = useCallback(
    (eventos: Evento[]) => {
      // Los botones de opciones van debajo de la pregunta del asistente.
      const ordenados = [...eventos.filter((e) => e.tipo !== "opciones"), ...eventos.filter((e) => e.tipo === "opciones")];
      for (const e of ordenados) {
        if (e.tipo === "texto") agregar({ tipo: "asistente", texto: e.texto });
        else if (e.tipo === "error") agregar({ tipo: "error", texto: e.texto });
        else if (e.tipo === "opciones") agregar({ tipo: "opciones", opciones: e.opciones });
        else if (e.tipo === "qr") setQrVisible(e.qr ?? []);
        else if (e.tipo === "propuesta") {
          setMensajes((ms) => [
            ...ms.map((m) => (m.tipo === "propuesta" && m.estado === "pendiente" ? { ...m, estado: "cancelada" as const } : m)),
            { id: nuevoId(), tipo: "propuesta", propuesta: e.propuesta, estado: "pendiente" },
          ]);
        } else if (e.tipo === "ejecutada") {
          if (e.ejecutada.ok) cerrarPropuesta("confirmada");
          agregar({ tipo: "ejecutada", ejecutada: e.ejecutada });
          if (e.ejecutada.ok) router.refresh();
        }
      }
    },
    [agregar, cerrarPropuesta, router],
  );

  // ------------------------------------------------------------------ texto
  function enviar(mensaje: string) {
    const limpio = mensaje.trim();
    if (!limpio || pensando) return;
    setTexto("");

    if (voz.current) {
      agregar({ tipo: "usuario", texto: limpio });
      voz.current.enviarTexto(limpio);
      return;
    }

    agregar({ tipo: "usuario", texto: limpio });
    iniciarPensar(async () => {
      const r = await conversar(historial.current, limpio, pendiente.current);
      historial.current = r.historial;
      pendiente.current = r.pendiente;
      aplicarEventos(r.eventos);
      // Si el modelo descartó la propuesta (cancelar_accion), la tarjeta queda como descartada.
      if (!r.pendiente) cerrarPropuesta("cancelada");
    });
  }

  /** Deja constancia en el historial del modelo de algo que el usuario hizo con un botón. */
  function anotarEnHistorial(nota: string) {
    historial.current = [
      ...historial.current,
      { role: "user", parts: [{ text: nota }] },
      { role: "model", parts: [{ text: "Entendido." }] },
    ];
  }

  // ---------------------------------------------------------- confirmación
  const [confirmando, iniciarConfirmar] = useTransition();

  function confirmar(p: Propuesta) {
    const origen: Origen = voz.current ? "voz" : "chat";
    iniciarConfirmar(async () => {
      const r = await confirmarPropuesta(p, origen);
      if (r.ok) {
        pendiente.current = null;
        cerrarPropuesta("confirmada");
        router.refresh();
      }
      agregar({ tipo: "ejecutada", ejecutada: r });
      const nota = `[Confirmé con el botón] ${r.ok ? "Resultado" : "Error"}: ${r.mensaje}${r.aviso ? ` ${r.aviso}` : ""}`;
      if (voz.current) voz.current.enviarTexto(nota);
      else anotarEnHistorial(nota);
    });
  }

  function cancelar() {
    pendiente.current = null;
    cerrarPropuesta("cancelada");
    setQrVisible([]);
    const nota = "[Cancelé la acción propuesta con el botón; no la registres]";
    if (voz.current) voz.current.enviarTexto(nota);
    else anotarEnHistorial(nota);
  }

  function elegirOpcion(idMensaje: number, opcion: string) {
    setMensajes((ms) => ms.map((m) => (m.id === idMensaje && m.tipo === "opciones" ? { ...m, usada: true } : m)));
    enviar(`Me refiero a: ${opcion}`);
  }

  // ------------------------------------------------------------------- voz
  const turnoUsuario = useRef<number | null>(null);
  const turnoAsistente = useRef<number | null>(null);

  function anexar(ref: React.RefObject<number | null>, tipo: "usuario" | "asistente", fragmento: string) {
    if (ref.current == null) {
      const id = nuevoId();
      ref.current = id;
      setMensajes((ms) => [...ms, { id, tipo, texto: fragmento.trimStart(), enCurso: true }]);
    } else {
      const id = ref.current;
      setMensajes((ms) => ms.map((m) => (m.id === id && "texto" in m ? { ...m, texto: m.texto + fragmento } : m)));
    }
  }

  function cerrarTurnos() {
    const ids = [turnoUsuario.current, turnoAsistente.current];
    turnoUsuario.current = null;
    turnoAsistente.current = null;
    setMensajes((ms) => ms.map((m) => (ids.includes(m.id) && "enCurso" in m ? { ...m, enCurso: false } : m)));
  }

  async function alternarVoz() {
    if (voz.current) {
      voz.current.detener();
      return;
    }
    setVozMinimizada(false);
    setEstadoVoz("conectando");
    try {
      // Sin await antes de esta llamada: el audio debe arrancar dentro del clic.
      voz.current = await iniciarVoz({
        alHablarUsuario: (f) => {
          // El usuario volvió a hablar: el turno anterior del asistente terminó.
          if (turnoAsistente.current != null) cerrarTurnos();
          anexar(turnoUsuario, "usuario", f);
        },
        alHablarAsistente: (f) => anexar(turnoAsistente, "asistente", f),
        alTerminarTurno: cerrarTurnos,
        alLlamarHerramienta: async (nombre, args) => {
          const r = await usarHerramienta(nombre, args, pendiente.current);
          if (r.pendiente !== undefined) pendiente.current = r.pendiente;
          const eventos: Evento[] = [];
          if (r.pendiente) eventos.push({ tipo: "propuesta", propuesta: r.pendiente });
          if (r.ejecutada) eventos.push({ tipo: "ejecutada", ejecutada: r.ejecutada });
          if (r.opciones) eventos.push({ tipo: "opciones", opciones: r.opciones });
          if (r.qr !== undefined) eventos.push({ tipo: "qr", qr: r.qr });
          if (r.pendiente === null && !r.ejecutada) cerrarPropuesta("cancelada");
          aplicarEventos(eventos);
          return r.respuesta;
        },
        alCambiarEstado: (e) => {
          if (e === "cerrada") {
            voz.current = null;
            cerrarTurnos();
            setNiveles(null);
            setEstadoVoz("apagada");
          } else setEstadoVoz(e);
        },
        alError: (msg) => agregar({ tipo: "error", texto: msg }),
      });
      const control = voz.current;
      setNiveles(() => control.niveles);
    } catch (e) {
      voz.current = null;
      setEstadoVoz("apagada");
      const msg = e instanceof Error ? e.message : String(e);
      agregar({
        tipo: "error",
        texto: /permission|denied|NotAllowed/i.test(msg) ? "Necesito permiso para usar el micrófono." : msg,
      });
    }
  }

  const vozActiva = estadoVoz !== "apagada";

  // Para la pantalla de voz: lo último que dijo el usuario y la respuesta que le sigue.
  const idxUsuario = mensajes.findLastIndex((m) => m.tipo === "usuario");
  const ultimoUsuario = idxUsuario >= 0 ? (mensajes[idxUsuario] as MensajeTexto) : null;
  const respuesta = mensajes.slice(idxUsuario + 1).findLast((m) => m.tipo === "asistente") as
    | MensajeTexto
    | undefined;
  const propuestaPendiente = mensajes.findLast((m) => m.tipo === "propuesta" && m.estado === "pendiente") as
    | Extract<Mensaje, { tipo: "propuesta" }>
    | undefined;
  const opcionesPendientes = mensajes.slice(idxUsuario + 1).findLast((m) => m.tipo === "opciones" && !m.usada) as
    | Extract<Mensaje, { tipo: "opciones" }>
    | undefined;
  const ultimaEjecutada = mensajes.slice(idxUsuario + 1).findLast((m) => m.tipo === "ejecutada") as
    | Extract<Mensaje, { tipo: "ejecutada" }>
    | undefined;

  return (
    <>
      {abierto && vozActiva && !vozMinimizada && (
        <ModoVoz
          estado={estadoVoz}
          niveles={niveles}
          dichoUsuario={ultimoUsuario?.texto ?? ""}
          usuarioHablando={Boolean(ultimoUsuario?.enCurso)}
          dichoAsistente={respuesta ? limpiarMarkdown(respuesta.texto) : ""}
          onTerminar={() => voz.current?.detener()}
          onVerChat={() => setVozMinimizada(true)}
        >
          {qrVisible.length > 0 && <PanelQr qrs={qrVisible} onCerrar={() => setQrVisible([])} className="mb-3" />}
          {propuestaPendiente ? (
            <TarjetaPropuesta
              propuesta={propuestaPendiente.propuesta}
              estado="pendiente"
              ocupado={confirmando}
              onConfirmar={() => confirmar(propuestaPendiente.propuesta)}
              onCancelar={cancelar}
            />
          ) : opcionesPendientes ? (
            <div className="flex flex-wrap justify-center gap-2">
              {opcionesPendientes.opciones.map((o) => (
                <button
                  key={o.id}
                  onClick={() => elegirOpcion(opcionesPendientes.id, o.texto)}
                  className="rounded-full bg-white px-4 py-2 text-sm font-medium hover:bg-salvia"
                >
                  {o.texto}
                </button>
              ))}
            </div>
          ) : ultimaEjecutada ? (
            <p
              className={clsx(
                "flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm",
                ultimaEjecutada.ejecutada.ok ? "bg-salvia" : "bg-red-100 text-peligro",
              )}
            >
              {ultimaEjecutada.ejecutada.ok ? <Check className="size-4" /> : <X className="size-4" />}
              <span>
                {ultimaEjecutada.ejecutada.mensaje}
                {ultimaEjecutada.ejecutada.aviso && <span className="block text-xs opacity-80">{ultimaEjecutada.ejecutada.aviso}</span>}
              </span>
            </p>
          ) : null}
        </ModoVoz>
      )}

      {/* Burbuja flotante (escritorio) */}
      <button
        onClick={() => setAbierto(true)}
        aria-label="Abrir asistente"
        className={clsx(
          "fixed bottom-6 right-6 z-30 hidden size-14 place-items-center rounded-full bg-oscuro text-miel shadow-xl ring-4 ring-white transition hover:scale-105 lg:grid",
          abierto && "lg:hidden",
        )}
      >
        <Sparkles className="size-6" />
      </button>

      {abierto && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/20 lg:bg-transparent" onClick={() => setAbierto(false)}>
          <section
            role="dialog"
            aria-label="Asistente"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full flex-col bg-panel shadow-2xl sm:max-w-[420px] lg:m-4 lg:h-[calc(100%-2rem)] lg:rounded-[2rem] lg:ring-1 lg:ring-black/5"
          >
            {/* Encabezado */}
            <header className="flex items-center gap-3 border-b border-linea px-5 py-4">
              <span className="grid size-9 place-items-center rounded-full bg-oscuro text-miel">
                <Sparkles className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-tight">Asistente</p>
                <p className="text-xs text-suave">
                  {estadoVoz === "conectando"
                    ? "Conectando la voz…"
                    : estadoVoz === "escuchando"
                      ? "Te escucho… habla con normalidad"
                      : estadoVoz === "hablando"
                        ? "Hablando…"
                        : "Escribe o toca el micrófono"}
                </p>
              </div>
              {vozActiva && vozMinimizada && (
                <button
                  onClick={() => setVozMinimizada(false)}
                  className="flex items-center gap-1.5 rounded-full bg-oscuro px-3 py-1.5 text-xs text-white"
                >
                  <AudioLines className="size-3.5 text-miel" /> Modo voz
                </button>
              )}
              <button onClick={() => setAbierto(false)} aria-label="Cerrar asistente" className="grid size-9 place-items-center rounded-full hover:bg-black/5">
                <X className="size-5" />
              </button>
            </header>

            {/* Mensajes */}
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {mensajes.length === 0 && (
                <div className="px-2 pt-6 text-center">
                  <p className="font-medium">¿En qué te ayudo?</p>
                  <p className="mt-1 text-sm text-suave">Puedo registrar ventas, crear productos, anotar mercadería que llega y responder sobre tu negocio.</p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {SUGERENCIAS.map((s) => (
                      <button
                        key={s}
                        onClick={() => (s.includes("…") ? setTexto(s.replace(" …", " ").replace("…", "")) : enviar(s))}
                        className="rounded-full bg-white px-3 py-1.5 text-xs ring-1 ring-linea hover:bg-fondo"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {mensajes.map((m) => {
                switch (m.tipo) {
                  case "usuario":
                    return (
                      <p key={m.id} className={clsx("ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-oscuro px-3.5 py-2 text-sm text-white", m.enCurso && "opacity-70")}>
                        {m.texto}
                      </p>
                    );
                  case "asistente":
                    return (
                      <p key={m.id} className="w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-bl-md bg-white px-3.5 py-2 text-sm ring-1 ring-black/5">
                        <TextoConNegritas texto={m.texto} />
                      </p>
                    );
                  case "error":
                    return (
                      <p key={m.id} className="rounded-xl bg-peligro/10 px-3.5 py-2 text-sm text-peligro">
                        {m.texto}
                      </p>
                    );
                  case "opciones":
                    return (
                      <div key={m.id} className="flex flex-wrap gap-2">
                        {m.opciones.map((o) => (
                          <button
                            key={o.id}
                            disabled={m.usada}
                            onClick={() => elegirOpcion(m.id, o.texto)}
                            className="rounded-full bg-white px-3 py-1.5 text-xs font-medium ring-1 ring-linea hover:bg-salvia disabled:opacity-50"
                          >
                            {o.texto}
                          </button>
                        ))}
                      </div>
                    );
                  case "ejecutada":
                    return (
                      <div
                        key={m.id}
                        className={clsx(
                          "flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm",
                          m.ejecutada.ok ? "bg-salvia" : "bg-peligro/10 text-peligro",
                        )}
                      >
                        {m.ejecutada.ok ? <Check className="size-4 shrink-0" /> : <X className="size-4 shrink-0" />}
                        <span className="flex-1">
                          {m.ejecutada.mensaje}
                          {m.ejecutada.aviso && <span className="mt-0.5 block text-xs opacity-80">{m.ejecutada.aviso}</span>}
                        </span>
                        {m.ejecutada.enlace && (
                          <Link href={m.ejecutada.enlace} onClick={() => setAbierto(false)} className="shrink-0 text-xs font-medium underline">
                            {m.ejecutada.textoEnlace ?? "Ver"}
                          </Link>
                        )}
                      </div>
                    );
                  case "propuesta":
                    return (
                      <TarjetaPropuesta
                        key={m.id}
                        propuesta={m.propuesta}
                        estado={m.estado}
                        ocupado={confirmando}
                        onConfirmar={() => confirmar(m.propuesta)}
                        onCancelar={cancelar}
                      />
                    );
                }
              })}

              {pensando && (
                <p className="flex w-fit items-center gap-2 rounded-2xl bg-white px-3.5 py-2 text-sm text-suave ring-1 ring-black/5">
                  <Loader2 className="size-4 animate-spin" /> Pensando…
                </p>
              )}
              <div ref={fin} />
            </div>

            {qrVisible.length > 0 && (
              <div className="max-h-[55%] overflow-y-auto border-t border-linea px-4 pt-3">
                <PanelQr qrs={qrVisible} onCerrar={() => setQrVisible([])} />
              </div>
            )}

            {/* Entrada */}
            <footer className="border-t border-linea p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  enviar(texto);
                }}
                className="flex items-center gap-2"
              >
                <button
                  type="button"
                  onClick={alternarVoz}
                  disabled={estadoVoz === "conectando"}
                  aria-label={vozActiva ? "Terminar conversación por voz" : "Hablar con el asistente"}
                  className={clsx(
                    "relative grid size-11 shrink-0 place-items-center rounded-full transition",
                    vozActiva ? "bg-peligro text-white" : "bg-oscuro text-white hover:bg-black",
                  )}
                >
                  {estadoVoz === "escuchando" && <span className="absolute inset-0 animate-ping rounded-full bg-peligro/40" />}
                  {estadoVoz === "conectando" ? (
                    <Loader2 className="size-5 animate-spin" />
                  ) : vozActiva ? (
                    <MicOff className="relative size-5" />
                  ) : (
                    <Mic className="size-5" />
                  )}
                </button>
                <input
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  placeholder={vozActiva ? "También puedes escribir…" : "Ej: vendí 2 telas oveja tomé"}
                  aria-label="Mensaje para el asistente"
                  className="min-w-0 flex-1 rounded-full border border-linea bg-white px-4 py-2.5 text-sm outline-none focus:border-oscuro"
                />
                <button
                  type="submit"
                  disabled={!texto.trim() || pensando}
                  aria-label="Enviar"
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-miel text-tinta disabled:opacity-40"
                >
                  <Send className="size-4" />
                </button>
              </form>
            </footer>
          </section>
        </div>
      )}
    </>
  );
}

function limpiarMarkdown(texto: string) {
  return texto.replace(/\*\*/g, "").replace(/^\s*[*-]\s+/gm, "");
}

/** Muestra **negritas** del modelo sin interpretar ningún otro HTML/markdown. */
function TextoConNegritas({ texto }: { texto: string }) {
  const partes = texto.split(/\*\*(.+?)\*\*/g);
  return <>{partes.map((p, i) => (i % 2 ? <b key={i}>{p}</b> : p.replace(/^\s*[*-]\s+/gm, "• ")))}</>;
}

function TarjetaPropuesta({
  propuesta: p,
  estado,
  ocupado,
  onConfirmar,
  onCancelar,
}: {
  propuesta: Propuesta;
  estado: "pendiente" | "confirmada" | "cancelada";
  ocupado: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  const icono = {
    venta: <Receipt className="size-4" />,
    traspaso: <ArrowRightLeft className="size-4" />,
    entrada: <PackagePlus className="size-4" />,
    anulacion: <Undo2 className="size-4" />,
    producto: <Package className="size-4" />,
  }[p.tipo];
  const titulo = {
    venta: "Venta",
    traspaso: "Traspaso",
    entrada: "Llegó mercadería",
    anulacion: "Anular venta",
    producto: "Producto nuevo",
  }[p.tipo];

  return (
    <div
      className={clsx(
        "rounded-2xl bg-white p-4 ring-1 transition",
        estado === "pendiente" ? "ring-2 ring-miel" : "ring-black/5",
        estado === "cancelada" && "opacity-50",
      )}
    >
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
        {icono} {titulo}
        {estado === "confirmada" && <span className="ml-auto rounded-full bg-salvia px-2 py-0.5 text-[11px] font-medium">Hecho</span>}
        {estado === "cancelada" && <span className="ml-auto text-[11px] font-normal text-suave">Descartado</span>}
      </p>

      {p.tipo === "venta" && (
        <>
          <ul className="space-y-1 text-sm">
            {p.items.map((i) => (
              <li key={i.producto_id} className="flex justify-between gap-3">
                <span>
                  {fmtCantidad(i.cantidad, i.unidad)} · {i.nombre}
                </span>
                <span className="shrink-0 tabular-nums">{formatoMoneda(i.subtotal)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex justify-between border-t border-linea pt-2 text-sm">
            <span className="text-suave">Total · {p.sucursal.nombre}</span>
            <span className="font-semibold tabular-nums">{formatoMoneda(p.total)}</span>
          </p>
        </>
      )}
      {p.tipo === "traspaso" && (
        <p className="text-sm">
          {fmtCantidad(p.cantidad, p.producto.unidad)} de <b>{p.producto.nombre}</b>
          <br />
          <span className="text-suave">
            {p.origen.nombre} → {p.destino.nombre}
          </span>
        </p>
      )}
      {p.tipo === "entrada" && (
        <p className="text-sm">
          +{fmtCantidad(p.cantidad, p.producto.unidad)} de <b>{p.producto.nombre}</b>
          <br />
          <span className="text-suave">en {p.sucursal.nombre}</span>
        </p>
      )}
      {p.tipo === "anulacion" && (
        <p className="text-sm">
          {p.venta.resumen}
          <br />
          <span className="text-suave">Total {formatoMoneda(p.venta.total)} · el stock se devuelve</span>
        </p>
      )}
      {p.tipo === "producto" && (
        <div className="text-sm">
          <p className="font-medium">{p.nombre}</p>
          <p className="text-suave">
            {formatoMoneda(p.precio_venta)} por {p.unidad}
            {p.precio_costo != null && ` · costo ${formatoMoneda(p.precio_costo)}`}
          </p>
          {p.categoria && <p className="text-suave">Categoría: {p.categoria.nombre}</p>}
          {p.stock_inicial > 0 && p.sucursal && (
            <p className="text-suave">
              Stock: {fmtCantidad(p.stock_inicial, p.unidad)} en {p.sucursal.nombre}
            </p>
          )}
          <p className="mt-2 text-xs text-suave">La foto y la etiqueta QR se agregan después, desde la ficha del producto.</p>
        </div>
      )}
      {"nota" in p && p.nota && <p className="mt-1 text-xs text-suave">Nota: {p.nota}</p>}

      {estado === "pendiente" && (
        <div className="mt-3 flex gap-2">
          <button
            onClick={onConfirmar}
            disabled={ocupado}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-oscuro py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {ocupado ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Confirmar
          </button>
          <button onClick={onCancelar} disabled={ocupado} className="rounded-full px-4 py-2 text-sm text-suave ring-1 ring-linea hover:bg-fondo">
            Cancelar
          </button>
        </div>
      )}
    </div>
  );
}
