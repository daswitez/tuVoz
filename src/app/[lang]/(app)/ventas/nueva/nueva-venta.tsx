"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { Minus, Package, Plus, Search, Trash2 } from "lucide-react";
import { Boton, MensajeError } from "@/components/ui";
import { useI18n } from "@/i18n/cliente";
import { registrarVenta } from "../actions";
import { PanelQr } from "@/components/qr/panel-qr";
import type { QrProducto } from "@/lib/asistente/tipos";

export type ProductoVenta = {
  id: string;
  nombre: string;
  alias: string[];
  unidad: string;
  precio: number;
  stock: number;
  foto: string | null;
  /** Contenido de la etiqueta QR del producto, si tiene. */
  qr: string | null;
};

type Linea = { producto: ProductoVenta; cantidad: string; precio: string };

const normalizar = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

const aNumero = (s: string) => Number(s.replace(",", "."));

export function NuevaVenta({
  productos,
  moneda,
  permitirNegativo,
}: {
  productos: ProductoVenta[];
  moneda: string;
  permitirNegativo: boolean;
}) {
  const { t, f } = useI18n();
  const dinero = (v: number) => f.dinero(v, moneda);
  const [busqueda, setBusqueda] = useState("");
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [nota, setNota] = useState("");
  const [error, setError] = useState<string>();
  const [exito, setExito] = useState<{ id: string; total: number }>();
  const [pendiente, iniciar] = useTransition();
  // QR de los productos de esta venta: se ve hasta que lo cierren o empiece otra venta.
  const [qrs, setQrs] = useState<QrProducto[]>([]);

  const resultados = useMemo(() => {
    const q = normalizar(busqueda);
    if (!q) return productos.slice(0, 8);
    const palabras = q.split(/\s+/);
    return productos
      .filter((p) => {
        const texto = normalizar([p.nombre, ...p.alias].join(" "));
        return palabras.every((w) => texto.includes(w));
      })
      .slice(0, 8);
  }, [busqueda, productos]);

  const total = lineas.reduce((s, l) => s + (aNumero(l.cantidad) || 0) * (aNumero(l.precio) || 0), 0);

  function agregar(p: ProductoVenta) {
    // Si la venta anterior ya terminó, este producto empieza una nueva: se limpian sus QR.
    const base = exito ? [] : qrs;
    setQrs(p.qr && !base.some((q) => q.producto_id === p.id) ? [...base, { producto_id: p.id, nombre: p.nombre, codigo: p.qr }] : base);
    setExito(undefined);
    setError(undefined);
    setLineas((ls) => {
      const i = ls.findIndex((l) => l.producto.id === p.id);
      if (i >= 0) {
        const copia = [...ls];
        copia[i] = { ...copia[i], cantidad: String((aNumero(copia[i].cantidad) || 0) + 1) };
        return copia;
      }
      return [...ls, { producto: p, cantidad: "1", precio: String(p.precio) }];
    });
    setBusqueda("");
  }

  function cambiar(id: string, campo: "cantidad" | "precio", valor: string) {
    setLineas((ls) => ls.map((l) => (l.producto.id === id ? { ...l, [campo]: valor } : l)));
  }

  function sumar(id: string, delta: number) {
    setLineas((ls) =>
      ls.map((l) => (l.producto.id === id ? { ...l, cantidad: String(Math.max(1, (aNumero(l.cantidad) || 0) + delta)) } : l)),
    );
  }

  function confirmar() {
    setError(undefined);
    const items = lineas.map((l) => ({
      producto_id: l.producto.id,
      cantidad: aNumero(l.cantidad),
      precio_unitario: aNumero(l.precio),
    }));
    if (items.some((i) => !(i.cantidad > 0))) return setError(t.ventas.revisaCantidades);
    if (items.some((i) => !(i.precio_unitario >= 0))) return setError(t.ventas.revisaPrecios);

    iniciar(async () => {
      const r = await registrarVenta({ items, nota });
      if (!r.ok) return setError(r.error);
      setExito({ id: r.ventaId, total });
      setLineas([]);
      setNota("");
    });
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_400px] [&>*]:min-w-0">
      {/* Buscador */}
      <div>
        <div className="relative mb-3">
          <Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-suave" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && resultados[0]) {
                e.preventDefault();
                agregar(resultados[0]);
              }
            }}
            autoFocus
            placeholder={t.ventas.buscarProducto}
            className="w-full rounded-full border border-linea bg-white py-3 pl-11 pr-4 text-sm outline-none focus:border-oscuro"
          />
        </div>

        {productos.length === 0 ? (
          <p className="rounded-2xl bg-white p-6 text-center text-sm text-suave">
            {t.ventas.sinProductos}{" "}
            <Link href="/productos/nuevo" className="underline">
              {t.ventas.creaUnoPrimero}
            </Link>
            .
          </p>
        ) : resultados.length === 0 ? (
          <p className="p-4 text-sm text-suave">{t.ventas.sinResultados(busqueda)}</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {resultados.map((p) => {
              const sinStock = p.stock <= 0 && !permitirNegativo;
              return (
                <li key={p.id}>
                  <button
                    onClick={() => agregar(p)}
                    disabled={sinStock}
                    className="flex w-full items-center gap-3 rounded-2xl bg-white p-2.5 text-left ring-1 ring-black/5 transition hover:shadow-md disabled:opacity-50"
                  >
                    <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-fondo">
                      {p.foto ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.foto} alt="" className="size-full object-cover" />
                      ) : (
                        <Package className="size-5 text-suave" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{p.nombre}</span>
                      <span className="text-xs text-suave">
                        {dinero(p.precio)} · {sinStock ? t.ventas.sinStock : t.ventas.hay(f.cantidad(p.stock, p.unidad))}
                      </span>
                    </span>
                    <Plus className="size-4 shrink-0 text-suave" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Carrito */}
      <div className="h-fit rounded-3xl bg-white p-5 ring-1 ring-black/5 xl:sticky xl:top-4">
        <h2 className="mb-4 font-semibold">{t.ventas.detalle}</h2>

        {qrs.length > 0 && <PanelQr qrs={qrs} onCerrar={() => setQrs([])} className="mb-4" />}

        {exito && (
          <div className="mb-4 rounded-2xl bg-salvia p-4 text-sm">
            ✓ {t.ventas.registrada} <b>{dinero(exito.total)}</b>.{" "}
            <Link href={`/ventas/${exito.id}`} className="underline">
              {t.ventas.verDetalle}
            </Link>
          </div>
        )}

        {lineas.length === 0 ? (
          <p className="py-8 text-center text-sm text-suave">{t.ventas.agregaProductos}</p>
        ) : (
          <ul className="mb-4 divide-y divide-linea">
            {lineas.map((l) => {
              const cant = aNumero(l.cantidad) || 0;
              const excede = !permitirNegativo && cant > l.producto.stock;
              return (
                <li key={l.producto.id} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium">{l.producto.nombre}</p>
                    <button
                      onClick={() => {
                        setLineas((ls) => ls.filter((x) => x.producto.id !== l.producto.id));
                        setQrs((qs) => qs.filter((q) => q.producto_id !== l.producto.id));
                      }}
                      aria-label={t.comun.quitar}
                      className="text-suave hover:text-peligro"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex items-center rounded-full bg-fondo">
                      <button onClick={() => sumar(l.producto.id, -1)} aria-label={t.ventas.menos} className="grid size-8 place-items-center">
                        <Minus className="size-3.5" />
                      </button>
                      <input
                        value={l.cantidad}
                        onChange={(e) => cambiar(l.producto.id, "cantidad", e.target.value)}
                        inputMode="decimal"
                        aria-label={t.ventas.cantidad}
                        className="w-12 bg-transparent text-center text-sm outline-none"
                      />
                      <button onClick={() => sumar(l.producto.id, 1)} aria-label={t.ventas.mas} className="grid size-8 place-items-center">
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                    <span className="text-xs text-suave">{f.unidad(l.producto.unidad, aNumero(l.cantidad) || 0)} ×</span>
                    <input
                      value={l.precio}
                      onChange={(e) => cambiar(l.producto.id, "precio", e.target.value)}
                      inputMode="decimal"
                      aria-label={t.ventas.precioUnitario}
                      className="w-20 rounded-lg border border-linea px-2 py-1 text-right text-sm outline-none focus:border-oscuro"
                    />
                    <span className="ml-auto text-sm font-medium">{dinero(cant * (aNumero(l.precio) || 0))}</span>
                  </div>
                  {excede && (
                    <p className="mt-1 text-xs text-peligro">{t.ventas.soloHay(f.cantidad(l.producto.stock, l.producto.unidad))}</p>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {lineas.length > 0 && (
          <>
            <input
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              placeholder={t.ventas.notaPlaceholder}
              className="mb-4 w-full rounded-xl border border-linea px-3 py-2 text-sm outline-none focus:border-oscuro"
            />
            <div className="mb-4 flex items-baseline justify-between border-t border-linea pt-4">
              <span className="text-sm text-suave">{t.comun.total}</span>
              <span className="text-2xl font-semibold">{dinero(total)}</span>
            </div>
            <div className="mb-3">
              <MensajeError mensaje={error} />
            </div>
            <Boton onClick={confirmar} disabled={pendiente} className="w-full py-3">
              {pendiente ? t.ventas.registrando : t.ventas.confirmar}
            </Boton>
          </>
        )}
      </div>
    </div>
  );
}
