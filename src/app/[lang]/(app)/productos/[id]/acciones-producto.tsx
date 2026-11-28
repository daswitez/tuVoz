"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import clsx from "clsx";
import { ArrowRightLeft, CircleCheck, Trash2 } from "lucide-react";
import { BotonLeerQr } from "@/components/qr/leer-qr";
import { Boton, Campo, MensajeError, Selector } from "@/components/ui";
import { useFormAccion } from "@/components/use-form-accion";
import { useI18n } from "@/i18n/cliente";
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
  const { t, f } = useI18n();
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
        <Selector label={t.productos.desde} name="origen" defaultValue={origen}>
          {sucursales.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nombre} ({s.stock})
            </option>
          ))}
        </Selector>
        <Selector label={t.productos.hacia} name="destino" defaultValue={destino}>
          {sucursales.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nombre}
            </option>
          ))}
        </Selector>
      </div>
      <Campo label={t.productos.cantidadEn(f.unidad(unidad, 2))} name="cantidad" inputMode="decimal" required />
      <Campo label={t.comun.notaOpcional} name="nota" />
      <MensajeError mensaje={estado?.error} />
      {estado?.ok && <p className="text-sm text-salvia-fuerte">{t.productos.traspasoRegistrado}</p>}
      <Boton type="submit" variante="secundario" disabled={pendiente} className="w-full">
        <ArrowRightLeft className="size-4" /> {pendiente ? t.productos.traspasando : t.productos.traspasar}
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
  const { t, f } = useI18n();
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
            {m === "entrada" ? t.productos.llegoMercaderia : t.productos.corregirConteo}
          </button>
        ))}
      </div>
      <SelectorSucursal name="sucursal_id" label={t.comun.sucursal} sucursales={sucursales} defaultValue={sucursalPorDefecto} />
      <Campo
        label={modo === "entrada" ? t.productos.cantidadLlego(f.unidad(unidad, 2)) : t.productos.stockReal(f.unidad(unidad, 2))}
        name="cantidad"
        inputMode="decimal"
        required
      />
      <Campo label={t.comun.notaOpcional} name="nota" placeholder={modo === "entrada" ? t.productos.notaEntrada : t.productos.notaAjuste} />
      <MensajeError mensaje={estado?.error} />
      {estado?.ok && <p className="text-sm text-salvia-fuerte">{t.productos.stockActualizado}</p>}
      <Boton type="submit" disabled={pendiente} className="w-full">
        {pendiente ? t.comun.guardando : t.comun.guardar}
      </Boton>
    </form>
  );
}

export function BotonDesactivar({ id, nombre }: { id: string; nombre: string }) {
  const { t } = useI18n();
  const [pendiente, iniciar] = useTransition();
  return (
    <Boton
      variante="peligro"
      className="w-full"
      disabled={pendiente}
      onClick={() => {
        if (confirm(t.productos.confirmarEliminar(nombre))) {
          iniciar(() => desactivarProducto(id));
        }
      }}
    >
      <Trash2 className="size-4" /> {t.productos.eliminarProducto}
    </Boton>
  );
}

/** Etiqueta QR del producto: se carga solo con una foto de la etiqueta (sin escribir nada). */
export function TarjetaQr({ id, tieneQr, puedeEditar }: { id: string; tieneQr: boolean; puedeEditar: boolean }) {
  const { t } = useI18n();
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
          <CircleCheck className="size-4" /> {t.productos.yaTieneQr}
        </p>
      ) : (
        <p className="text-sm text-suave">
          {puedeEditar ? t.productos.qrAyuda : t.productos.sinQr}
        </p>
      )}
      {puedeEditar && (
        <div className="flex flex-wrap gap-2">
          <BotonLeerQr
            onCodigo={guardar}
            texto={pendiente ? t.comun.guardando : tieneQr ? t.productos.cambiarEtiqueta : t.productos.subirFotoQr}
            oscuro={!tieneQr}
          />
          {tieneQr && (
            <button
              type="button"
              disabled={pendiente}
              onClick={() => confirm(t.productos.confirmarQuitarQr) && guardar(null)}
              className="px-3 py-2.5 text-sm text-suave hover:text-peligro"
            >
              {t.comun.quitar}
            </button>
          )}
        </div>
      )}
      <MensajeError mensaje={error ?? undefined} />
    </div>
  );
}
