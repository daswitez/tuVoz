import type { Metadata } from "next";
import { Suspense } from "react";
import { MapPin } from "lucide-react";
import { obtenerContexto } from "@/lib/contexto";
import { urlFoto } from "@/lib/supabase/env";
import { obtenerI18n } from "@/i18n/servidor";
import { Cargando, Encabezado, Tarjeta } from "@/components/ui";
import { SelectorSucursal } from "@/components/selector-sucursal";
import { NuevaVenta, type ProductoVenta } from "./nueva-venta";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await obtenerI18n();
  return { title: t.ventas.nueva };
}

export default async function NuevaVentaPage() {
  const { t } = await obtenerI18n();
  return (
    <>
      <Encabezado titulo={t.ventas.nueva} subtitulo={t.ventas.nuevaSubtitulo} />
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  const [{ supabase, negocio, sucursal, sucursales, puedeVerTodas }, { t }] = await Promise.all([obtenerContexto(), obtenerI18n()]);

  if (!sucursal) {
    return (
      <Tarjeta className="max-w-md">
        <p className="mb-1 flex items-center gap-2 font-semibold">
          <MapPin className="size-4" /> {t.ventas.enQueSucursal}
        </p>
        <p className="mb-4 text-sm text-suave">{t.ventas.estasViendoTodas}</p>
        <SelectorSucursal sucursales={sucursales} actual={null} puedeVerTodas={puedeVerTodas} />
      </Tarjeta>
    );
  }

  const [{ data }, { data: stocks }, { data: qrs }] = await Promise.all([
    supabase
      .from("productos")
      .select("id, nombre, alias, unidad, precio_venta, foto_path")
      .eq("activo", true)
      .eq("negocio_id", negocio.id)
      .order("nombre"),
    supabase.from("stock_sucursal").select("producto_id, stock").eq("sucursal_id", sucursal.id),
    // Aparte: si la columna del QR aún no existe, la venta sigue funcionando.
    supabase.from("productos").select("id, codigo_qr").eq("negocio_id", negocio.id).not("codigo_qr", "is", null),
  ]);

  const productos: ProductoVenta[] = (data ?? []).map((p) => ({
    id: p.id,
    nombre: p.nombre,
    alias: p.alias ?? [],
    unidad: p.unidad,
    precio: Number(p.precio_venta),
    stock: Number(stocks?.find((s) => s.producto_id === p.id)?.stock ?? 0),
    foto: urlFoto(p.foto_path),
    qr: (qrs?.find((q) => q.id === p.id)?.codigo_qr as string | undefined) ?? null,
  }));

  return (
    <>
      {sucursales.length > 1 && (
        <p className="mb-4 flex items-center gap-1.5 text-sm text-suave">
          <MapPin className="size-4" /> {t.ventas.vendiendoEn} <b className="text-tinta">{sucursal.nombre}</b>
        </p>
      )}
      <NuevaVenta
        key={sucursal.id}
        productos={productos}
        moneda={negocio.moneda}
        permitirNegativo={negocio.permitir_stock_negativo}
      />
    </>
  );
}
