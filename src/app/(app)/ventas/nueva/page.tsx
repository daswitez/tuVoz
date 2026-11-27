import type { Metadata } from "next";
import { Suspense } from "react";
import { MapPin } from "lucide-react";
import { obtenerContexto } from "@/lib/contexto";
import { urlFoto } from "@/lib/supabase/env";
import { Cargando, Encabezado, Tarjeta } from "@/components/ui";
import { SelectorSucursal } from "@/components/selector-sucursal";
import { NuevaVenta, type ProductoVenta } from "./nueva-venta";

export const metadata: Metadata = { title: "Nueva venta" };

export default function NuevaVentaPage() {
  return (
    <>
      <Encabezado titulo="Nueva venta" subtitulo="Busca los productos y confirma. También puedes dictarla al asistente 🎙️" />
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  const { supabase, negocio, sucursal, sucursales, puedeVerTodas } = await obtenerContexto();

  if (!sucursal) {
    return (
      <Tarjeta className="max-w-md">
        <p className="mb-1 flex items-center gap-2 font-semibold">
          <MapPin className="size-4" /> ¿En qué sucursal es la venta?
        </p>
        <p className="mb-4 text-sm text-suave">Estás viendo todas las sucursales. Elige una para vender.</p>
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
          <MapPin className="size-4" /> Vendiendo en <b className="text-tinta">{sucursal.nombre}</b>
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
