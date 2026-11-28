import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import QRCode from "qrcode";
import { obtenerContexto } from "@/lib/contexto";
import { obtenerI18n } from "@/i18n/servidor";
import { ROLES, type Rol } from "@/lib/tipos";
import { Cargando, Encabezado, Tarjeta } from "@/components/ui";
import { FilaMiembro, FormInvitacion, TarjetaInvitacion } from "./componentes";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await obtenerI18n();
  return { title: t.equipo.titulo };
}

export default async function EquipoPage() {
  const { t } = await obtenerI18n();
  return (
    <>
      <Encabezado titulo={t.equipo.titulo} subtitulo={t.equipo.subtitulo} />
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  const [{ supabase, negocio, rol, esAdmin, userId, sucursales, sucursal }, { t, f }] = await Promise.all([obtenerContexto(), obtenerI18n()]);

  const [{ data: miembros }, { data: invitaciones }] = await Promise.all([
    supabase
      .from("miembros")
      .select("user_id, rol, sucursal_id, created_at, perfiles(nombre, email)")
      .eq("negocio_id", negocio.id)
      .order("created_at"),
    esAdmin
      ? supabase
          .from("invitaciones")
          .select("id, codigo, rol, usos, usos_max, expira_en, perfiles(nombre), sucursales(nombre)")
          .eq("negocio_id", negocio.id)
          .gt("expira_en", new Date().toISOString())
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const h = await headers();
  const origen = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;

  const activas = await Promise.all(
    (invitaciones ?? [])
      .filter((i) => i.usos_max == null || i.usos < i.usos_max)
      .map(async (i) => {
        const enlace = `${origen}/unirse?codigo=${i.codigo}`;
        return {
          id: i.id,
          codigo: i.codigo,
          rol: i.rol as Rol,
          enlace,
          qr: await QRCode.toString(enlace, { type: "svg", margin: 1, color: { dark: "#1c1c1c", light: "#ffffff" } }),
          detalle: [
            (i.sucursales as unknown as { nombre: string } | null)?.nombre,
            i.usos_max == null ? t.equipo.usoIlimitado(i.usos) : t.equipo.unSoloUso,
            t.equipo.vence(f.fecha(i.expira_en)),
          ]
            .filter(Boolean)
            .join(" · "),
          creador: (i.perfiles as unknown as { nombre: string } | null)?.nombre ?? "—",
        };
      }),
  );

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_420px] [&>*]:min-w-0">
      <Tarjeta>
        <h2 className="mb-4 font-semibold">{t.equipo.miembros(miembros?.length ?? 0)}</h2>
        <ul className="divide-y divide-linea">
          {miembros?.map((m) => {
            const perfil = m.perfiles as unknown as { nombre: string; email: string | null } | null;
            const suRol = m.rol as Rol;
            const esYo = m.user_id === userId;
            // Mismas reglas que la función SQL cambiar_rol / quitar_miembro
            const puedeGestionar = !esYo && (rol === "dueno" || (rol === "admin" && suRol === "empleado"));
            return (
              <FilaMiembro
                key={m.user_id}
                userId={m.user_id}
                nombre={perfil?.nombre ?? "—"}
                email={perfil?.email ?? ""}
                rol={suRol}
                desde={f.fecha(m.created_at)}
                esYo={esYo}
                puedeGestionar={puedeGestionar}
                rolesAsignables={rol === "dueno" ? ["dueno", "admin", "empleado"] : ["empleado"]}
                sucursalId={(m.sucursal_id as string | null) ?? null}
                sucursales={sucursales}
                puedeAsignar={esAdmin && !esYo && (rol === "dueno" || suRol === "empleado")}
              />
            );
          })}
        </ul>
        <div className="mt-6 rounded-2xl bg-panel p-4 text-xs text-suave">
          {ROLES.map((r) => (
            <p key={r}>
              <b className="text-tinta">{t.roles[r].nombre}:</b> {t.roles[r].descripcion}.
            </p>
          ))}
        </div>
      </Tarjeta>

      {esAdmin ? (
        <div className="space-y-4">
          <Tarjeta>
            <h2 className="mb-1 font-semibold">{t.equipo.invitar}</h2>
            <p className="mb-4 text-sm text-suave">
              {t.equipo.invitarAyuda}
            </p>
            <FormInvitacion puedeInvitarAdmin={rol === "dueno"} sucursales={sucursales} sucursalPorDefecto={sucursal?.id} />
          </Tarjeta>
          {activas.map((inv) => (
            <TarjetaInvitacion key={inv.id} {...inv} />
          ))}
        </div>
      ) : (
        <Tarjeta className="h-fit text-sm text-suave">
          {t.equipo.tuCargoEs} <b className="text-tinta">{t.roles[rol].nombre}</b>. {t.equipo.pideleAlDueno}
        </Tarjeta>
      )}
    </div>
  );
}
