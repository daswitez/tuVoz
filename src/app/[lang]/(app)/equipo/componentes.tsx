"use client";

import { useState, useTransition } from "react";
import { Check, Copy, LogOut, MapPin, Trash2, UserMinus } from "lucide-react";
import clsx from "clsx";
import { Boton, MensajeError, Selector } from "@/components/ui";
import { useFormAccion } from "@/components/use-form-accion";
import type { Rol } from "@/lib/tipos";
import { useI18n } from "@/i18n/cliente";
import { asignarSucursal, cambiarRol, crearInvitacion, quitarMiembro, revocarInvitacion } from "./actions";

const COLOR_ROL: Record<Rol, string> = {
  dueno: "bg-miel",
  admin: "bg-lavanda",
  empleado: "bg-salvia",
};

export function FilaMiembro({
  userId,
  nombre,
  email,
  rol,
  desde,
  esYo,
  puedeGestionar,
  rolesAsignables,
  sucursalId,
  sucursales,
  puedeAsignar,
}: {
  userId: string;
  nombre: string;
  email: string;
  rol: Rol;
  desde: string;
  esYo: boolean;
  puedeGestionar: boolean;
  rolesAsignables: Rol[];
  sucursalId: string | null;
  sucursales: { id: string; nombre: string }[];
  puedeAsignar: boolean;
}) {
  const { t } = useI18n();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string>();

  function ejecutar(fn: () => Promise<{ error?: string }>) {
    setError(undefined);
    iniciar(async () => {
      const r = await fn();
      if (r?.error) setError(r.error);
    });
  }

  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-fondo font-semibold uppercase">
          {nombre.slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">
            {nombre} {esYo && <span className="text-xs font-normal text-suave">{t.equipo.tu}</span>}
          </p>
          <p className="truncate text-xs text-suave">
            {email} · {t.equipo.desde(desde)}
          </p>
        </div>

        {puedeGestionar ? (
          <select
            value={rol}
            disabled={pendiente}
            onChange={(e) => {
              const nuevo = e.target.value as Rol;
              if (confirm(t.equipo.confirmarCargo(nombre, t.roles[nuevo].nombre, nuevo === "dueno"))) {
                ejecutar(() => cambiarRol(userId, nuevo));
              }
            }}
            aria-label={t.equipo.cargoDe(nombre)}
            className="rounded-full border border-linea bg-white px-3 py-1.5 text-sm"
          >
            {(rolesAsignables.includes(rol) ? rolesAsignables : [rol, ...rolesAsignables]).map((r) => (
              <option key={r} value={r}>
                {t.roles[r].nombre}
              </option>
            ))}
          </select>
        ) : (
          <span className={clsx("rounded-full px-3 py-1 text-xs font-medium", COLOR_ROL[rol])}>{t.roles[rol].nombre}</span>
        )}

        {puedeGestionar && (
          <button
            disabled={pendiente}
            aria-label={t.equipo.quitarA(nombre)}
            onClick={() => confirm(t.equipo.confirmarQuitar(nombre)) && ejecutar(() => quitarMiembro(userId))}
            className="grid size-8 place-items-center rounded-full text-suave hover:bg-peligro/10 hover:text-peligro"
          >
            <UserMinus className="size-4" />
          </button>
        )}
        {esYo && (
          <button
            disabled={pendiente}
            aria-label={t.equipo.salir}
            title={t.equipo.salir}
            onClick={() => confirm(t.equipo.confirmarSalir) && ejecutar(() => quitarMiembro(userId))}
            className="grid size-8 place-items-center rounded-full text-suave hover:bg-peligro/10 hover:text-peligro"
          >
            <LogOut className="size-4" />
          </button>
        )}
      </div>
      {/* Sucursal: solo aplica a empleados (dueño y administradores siempre ven todas) */}
      <div className="mt-2 flex items-center gap-2 pl-13 text-xs text-suave">
        <MapPin className="size-3.5 shrink-0" />
        {rol !== "empleado" ? (
          <span>{t.equipo.todasPorCargo}</span>
        ) : puedeAsignar ? (
          <>
            <select
              value={sucursalId ?? ""}
              disabled={pendiente}
              aria-label={t.equipo.sucursalDe(nombre)}
              onChange={(e) => ejecutar(() => asignarSucursal(userId, e.target.value || null))}
              className="rounded-lg border border-linea bg-white px-2 py-1 text-xs"
            >
              {sucursales.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
              <option value="">{t.comun.todasLasSucursales}</option>
            </select>
            {!sucursalId && <span className="text-miel-fuerte">{t.equipo.sinSucursalFija}</span>}
          </>
        ) : (
          <span>{sucursales.find((s) => s.id === sucursalId)?.nombre ?? t.comun.todasLasSucursales}</span>
        )}
      </div>
      <div className="mt-2 empty:hidden">
        <MensajeError mensaje={error} />
      </div>
    </li>
  );
}

export function FormInvitacion({
  puedeInvitarAdmin,
  sucursales,
  sucursalPorDefecto,
}: {
  puedeInvitarAdmin: boolean;
  sucursales: { id: string; nombre: string }[];
  sucursalPorDefecto?: string;
}) {
  const { t } = useI18n();
  const [estado, onSubmit, pendiente] = useFormAccion(crearInvitacion);
  const [rolElegido, setRolElegido] = useState("empleado");
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Selector label={t.equipo.cargo} name="rol" value={rolElegido} onChange={(e) => setRolElegido(e.target.value)}>
          <option value="empleado">{t.roles.empleado.nombre}</option>
          {puedeInvitarAdmin && <option value="admin">{t.roles.admin.nombre}</option>}
        </Selector>
        <Selector label={t.equipo.venceEn} name="dias" defaultValue="7">
          <option value="1">{t.equipo.dias(1)}</option>
          <option value="7">{t.equipo.dias(7)}</option>
          <option value="30">{t.equipo.dias(30)}</option>
        </Selector>
      </div>
      {rolElegido === "empleado" && (
        // Siempre visible: aunque haya una sola sucursal, el empleado queda asignado a ella
        // y no ve automáticamente las sucursales que se abran después.
        <Selector label={t.equipo.trabajaraEn} name="sucursal_id" defaultValue={sucursalPorDefecto ?? sucursales[0]?.id ?? "todas"}>
          {sucursales.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nombre}
            </option>
          ))}
          <option value="todas">{t.comun.todasLasSucursales}</option>
        </Selector>
      )}
      <Selector label={t.equipo.usos} name="usos" defaultValue="1">
        <option value="1">{t.equipo.unaPersona}</option>
        <option value="ilimitado">{t.equipo.variasPersonas}</option>
      </Selector>
      <MensajeError mensaje={estado?.error} />
      <Boton type="submit" disabled={pendiente} className="w-full">
        {pendiente ? t.equipo.generando : t.equipo.generar}
      </Boton>
    </form>
  );
}

export function TarjetaInvitacion({
  id,
  codigo,
  rol,
  enlace,
  qr,
  detalle,
  creador,
}: {
  id: string;
  codigo: string;
  rol: Rol;
  enlace: string;
  qr: string;
  detalle: string;
  creador: string;
}) {
  const { t } = useI18n();
  const [copiado, setCopiado] = useState(false);
  const [verQr, setVerQr] = useState(false);
  const [pendiente, iniciar] = useTransition();

  async function copiar() {
    try {
      await navigator.clipboard.writeText(enlace);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      prompt(t.equipo.copiaEnlace, enlace);
    }
  }

  return (
    <div className="rounded-3xl bg-white p-5 ring-1 ring-black/5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-2xl font-semibold tracking-[0.2em]">{codigo}</p>
          <p className="mt-1 text-xs text-suave">
            <span className={clsx("mr-1 rounded-full px-2 py-0.5 font-medium text-tinta", COLOR_ROL[rol])}>{t.roles[rol].nombre}</span>
            {detalle} · {t.equipo.por(creador)}
          </p>
        </div>
        <button
          disabled={pendiente}
          aria-label={t.equipo.revocar}
          onClick={() => confirm(t.equipo.confirmarRevocar(codigo)) && iniciar(() => revocarInvitacion(id))}
          className="grid size-8 shrink-0 place-items-center rounded-full text-suave hover:bg-peligro/10 hover:text-peligro"
        >
          <Trash2 className="size-4" />
        </button>
      </div>

      {verQr && (
        <div
          className="mx-auto mt-4 w-full max-w-[220px] [&_svg]:h-auto [&_svg]:w-full"
          role="img"
          aria-label={t.equipo.qrPara(codigo)}
          dangerouslySetInnerHTML={{ __html: qr }}
        />
      )}

      <div className="mt-4 flex gap-2">
        <Boton variante="secundario" className="flex-1 px-3" onClick={() => setVerQr((v) => !v)}>
          {verQr ? t.equipo.ocultarQr : t.equipo.mostrarQr}
        </Boton>
        <Boton variante="secundario" className="flex-1 px-3" onClick={copiar}>
          {copiado ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copiado ? t.equipo.copiado : t.equipo.copiarEnlace}
        </Boton>
      </div>
    </div>
  );
}
