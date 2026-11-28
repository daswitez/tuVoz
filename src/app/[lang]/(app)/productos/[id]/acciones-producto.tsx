"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import clsx from "clsx";
import { ArrowRightLeft, CircleCheck, Trash2 } from "lucide-react";
import { BotonLeerQr } from "@/components/qr/leer-qr";
import { Boton, Campo, MensajeError, Selector } from "@/components/ui";
import { useFormAccion } from "@/components/use-form-accion";
import { asignarQr, desactivarProducto, moverStock, transferirStock } from "../actions";

type SucursalOpcion = { id: string; nombre: string };

function SelectorSucursal({ name, label, sucursales, defaultValue }: { name: string; label: string; sucursales: SucursalOpcion[]; defaultValue?: string }) {
  if (sucursales.length <= 1) return <input type="hidden" name={name} value={sucursales[0]?.id ?? ""} />;
  return (
    <Selector label={label} name={name} defaultValue={defaultValue}>
      {sucursales.map((s) => (
        <option key={s.id} value={s.id}>
          {s.nombre}
        </option>
      ))}
    </Selector>
  );
}

export function FormTraspaso({
  id,
  unidad,
  sucursales,
  origenPorDefecto,
}: {
  id: string;
  unidad: string;
  sucursales: (SucursalOpcion & { stock: number })[];
  origenPorDefecto?: string;
}) {
  const [estado, onSubmit, pendiente] = useFormAccion(transferirStock.bind(null, id));
  const form = useRef<HTMLFormElement>(null);
  const origen = origenPorDefecto ?? sucursales.find((s) => s.stock > 0)?.id ?? sucursales[0]?.id;
  const destino = sucursales.find((s) => s.id !== origen)?.id;

  useEffect(() => {
    if (estado?.ok) form.current?.reset();
  }, [estado]);

  return (
    <form ref={form} onSubmit={onSubmit} className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Selector label="Desde" name="origen" defaultValue={origen}>
          {sucursales.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nombre} ({s.stock})
            </option>
          ))}
        </Selector>
        <Selector label="Hacia" name="destino" defaultValue={destino}>
          {sucursales.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nombre}
            </option>
          ))}
        </Selector>
      </div>
      <Campo label={`Cantidad (${unidad})`} name="cantidad" inputMode="decimal" required />
      <Campo label="Nota (opcional)" name="nota" />
      <MensajeError mensaje={estado?.error} />
      {estado?.ok && <p className="text-sm text-salvia-fuerte">✓ Traspaso registrado</p>}
      <Boton type="submit" variante="secundario" disabled={pendiente} className="w-full">
        <ArrowRightLeft className="size-4" /> {pendiente ? "Traspasando..." : "Traspasar"}
      </Boton>
    </form>
  );
}

export function FormStock({
  id,
  unidad,
  puedeCorregir,
  sucursales,
  sucursalPorDefecto,
}: {
  id: string;
  unidad: string;
  puedeCorregir: boolean;
  sucursales: SucursalOpcion[];
  sucursalPorDefecto?: string;
}) {
  const [modo, setModo] = useState<"entrada" | "ajuste">("entrada");
  const [estado, onSubmit, pendiente] = useFormAccion(moverStock.bind(null, id));
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (estado?.ok) form.current?.reset();
  }, [estado]);

  return (
    <form ref={form} onSubmit={onSubmit} className="space-y-3">
      <input type="hidden" name="modo" value={modo} />
      <div className={clsx("grid grid-cols-2 gap-1 rounded-full bg-fondo p-1 text-sm", !puedeCorregir && "hidden")}>
        {(["entrada", "ajuste"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setModo(m)}
            className={clsx("rounded-full py-1.5", modo === m ? "bg-white font-medium shadow-sm" : "text-suave")}
          >
            {m === "entrada" ? "Llegó mercadería" : "Corregir conteo"}
          </button>
        ))}
      </div>
      <SelectorSucursal name="sucursal_id" label="Sucursal" sucursales={sucursales} defaultValue={sucursalPorDefecto} />
      <Campo
        label={modo === "entrada" ? `Cantidad que llegó (${unidad})` : `Stock real contado (${unidad})`}
        name="cantidad"
        inputMode="decimal"
        required
      />
      <Campo label="Nota (opcional)" name="nota" placeholder={modo === "entrada" ? "Ej: proveedor X" : "Ej: inventario mensual"} />
      <MensajeError mensaje={estado?.error} />
      {estado?.ok && <p className="text-sm text-salvia-fuerte">✓ Stock actualizado</p>}
      <Boton type="submit" disabled={pendiente} className="w-full">
        {pendiente ? "Guardando..." : "Guardar"}
      </Boton>
    </form>
  );
}

export function BotonDesactivar({ id, nombre }: { id: string; nombre: string }) {
  const [pendiente, iniciar] = useTransition();
  return (
    <Boton
      variante="peligro"
      className="w-full"
      disabled={pendiente}
      onClick={() => {
        if (confirm(`¿Eliminar "${nombre}"? Dejará de aparecer en tu inventario, pero las ventas pasadas se conservan.`)) {
          iniciar(() => desactivarProducto(id));
        }
      }}
    >
      <Trash2 className="size-4" /> Eliminar producto
    </Boton>
  );
}

/** Etiqueta QR del producto: se carga solo con una foto de la etiqueta (sin escribir nada). */
export function TarjetaQr({ id, tieneQr, puedeEditar }: { id: string; tieneQr: boolean; puedeEditar: boolean }) {
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function guardar(codigo: string | null) {
    setError(null);
    iniciar(async () => {
      const r = await asignarQr(id, codigo);
      if (r?.error) setError(r.error);
    });
  }

  return (
    <div className="space-y-3">
      {tieneQr ? (
        <p className="flex items-center gap-2 text-sm text-salvia-fuerte">
          <CircleCheck className="size-4" /> Este producto ya tiene su etiqueta QR
        </p>
      ) : (
        <p className="text-sm text-suave">
          {puedeEditar
            ? "¿Tiene una etiqueta QR pegada? Sácale una foto y así lo encontrarás con solo escanearla."
            : "Este producto todavía no tiene etiqueta QR."}
        </p>
      )}
      {puedeEditar && (
        <div className="flex flex-wrap gap-2">
          <BotonLeerQr
            onCodigo={guardar}
            texto={pendiente ? "Guardando..." : tieneQr ? "Cambiar etiqueta" : "Subir foto del QR"}
            className={tieneQr ? "" : "bg-oscuro text-white ring-0 hover:bg-oscuro/90"}
          />
          {tieneQr && (
            <button
              type="button"
              disabled={pendiente}
              onClick={() => confirm("¿Quitar la etiqueta QR de este producto?") && guardar(null)}
              className="px-3 py-2.5 text-sm text-suave hover:text-peligro"
            >
              Quitar
            </button>
          )}
        </div>
      )}
      <MensajeError mensaje={error ?? undefined} />
    </div>
  );
}
