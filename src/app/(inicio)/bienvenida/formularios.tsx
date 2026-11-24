"use client";

import { Boton, Campo, MensajeError, Selector } from "@/components/ui";
import { useFormAccion } from "@/components/use-form-accion";
import { MONEDAS } from "@/lib/tipos";
import { crearNegocio, unirseConCodigo } from "../actions";

export function FormCrearNegocio() {
  const [estado, onSubmit, pendiente] = useFormAccion(crearNegocio);
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Campo label="Nombre del negocio" name="nombre" placeholder="Ej: Telas Don José" required />
      <Selector label="Moneda" name="moneda" defaultValue="BOB">
        {MONEDAS.map((m) => (
          <option key={m.codigo} value={m.codigo}>
            {m.nombre}
          </option>
        ))}
      </Selector>
      <MensajeError mensaje={estado?.error} />
      <Boton type="submit" disabled={pendiente} className="w-full">
        {pendiente ? "Creando..." : "Crear negocio"}
      </Boton>
    </form>
  );
}

export function FormUnirse({ codigoInicial }: { codigoInicial?: string }) {
  const [estado, onSubmit, pendiente] = useFormAccion(unirseConCodigo);
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Código de invitación</span>
        <input
          name="codigo"
          defaultValue={codigoInicial}
          required
          maxLength={8}
          autoCapitalize="characters"
          autoComplete="off"
          placeholder="Ej: 7F3A9C1B"
          className="w-full rounded-xl bg-white/10 px-3.5 py-2.5 text-center font-mono text-lg uppercase tracking-[0.3em] text-white outline-none ring-1 ring-white/15 placeholder:text-sm placeholder:tracking-normal placeholder:text-white/40 focus:ring-miel"
        />
      </label>
      {estado?.error && <p className="rounded-xl bg-peligro/20 px-3.5 py-2.5 text-sm text-red-200">{estado.error}</p>}
      <button
        type="submit"
        disabled={pendiente}
        className="w-full rounded-full bg-miel py-2.5 text-sm font-medium text-tinta hover:brightness-95 disabled:opacity-50"
      >
        {pendiente ? "Uniéndome..." : "Unirme"}
      </button>
    </form>
  );
}
