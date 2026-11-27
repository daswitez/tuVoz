"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useFormAccion } from "@/components/use-form-accion";
import { CircleCheck, ImagePlus, X } from "lucide-react";
import { BotonLeerQr } from "@/components/qr/leer-qr";
import { ElegirImagen } from "@/components/elegir-imagen";
import { Boton, Campo, MensajeError, Selector } from "@/components/ui";
import { UNIDADES, type Categoria, type EstadoForm, type Producto } from "@/lib/tipos";

type Props = {
  accion: (estado: EstadoForm, formData: FormData) => Promise<EstadoForm>;
  categorias: Pick<Categoria, "id" | "nombre">[];
  producto?: Producto;
  fotoUrl?: string | null;
  sucursales?: { id: string; nombre: string }[];
  sucursalPorDefecto?: string;
};

/** Reduce la foto en el navegador (las de celular pesan 5-10 MB). */
async function reducirImagen(archivo: File, maxLado = 1200): Promise<File> {
  const bitmap = await createImageBitmap(archivo);
  const escala = Math.min(1, maxLado / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
  if (!blob) return archivo;
  return new File([blob], archivo.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}

export function FormProducto({ accion, categorias, producto, fotoUrl, sucursales = [], sucursalPorDefecto }: Props) {
  const [estado, onSubmit, pendiente] = useFormAccion(accion);
  const [vista, setVista] = useState<string | null>(fotoUrl ?? null);
  const [quitar, setQuitar] = useState(false);
  const [codigoQr, setCodigoQr] = useState(producto?.codigo_qr ?? "");
  const inputFoto = useRef<HTMLInputElement>(null);
  const editando = Boolean(producto);
  const unidades = producto && !UNIDADES.includes(producto.unidad as never) ? [producto.unidad, ...UNIDADES] : UNIDADES;

  /** La foto (de cámara o galería) se reduce y se pone en el input oculto que viaja con el formulario. */
  async function alElegirFoto(archivo: File) {
    let final = archivo;
    try {
      final = await reducirImagen(archivo);
    } catch {}
    const dt = new DataTransfer();
    dt.items.add(final);
    if (inputFoto.current) inputFoto.current.files = dt.files;
    setVista(URL.createObjectURL(final));
    setQuitar(false);
  }

  function quitarFoto() {
    if (inputFoto.current) inputFoto.current.value = "";
    setVista(null);
    setQuitar(true);
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-6 lg:grid-cols-[220px_1fr]">
      {/* Foto */}
      <div>
        <span className="mb-1.5 block text-sm font-medium">Foto (opcional)</span>
        <div className={`relative aspect-square rounded-2xl border-2 border-dashed border-linea bg-white ${vista ? "overflow-hidden" : ""}`}>
          {vista ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={vista} alt="Foto del producto" className="size-full object-cover" />
              <button
                type="button"
                onClick={quitarFoto}
                aria-label="Quitar foto"
                className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-black/60 text-white"
              >
                <X className="size-4" />
              </button>
            </>
          ) : (
            <div className="grid size-full place-items-center">
              <ElegirImagen
                onArchivo={alElegirFoto}
                alinear="centro"
                className="flex flex-col items-center justify-center gap-2 rounded-xl p-4 text-sm text-suave hover:bg-panel"
              >
                <ImagePlus className="size-8" />
                Agregar foto
              </ElegirImagen>
            </div>
          )}
        </div>
        <input ref={inputFoto} type="file" name="foto" accept="image/jpeg,image/png,image/webp" className="hidden" />
        {quitar && <input type="hidden" name="quitar_foto" value="on" />}
      </div>

      {/* Datos */}
      <div className="space-y-4">
        <Campo label="Nombre" name="nombre" defaultValue={producto?.nombre} placeholder="Ej: Tela oveja tomé 50 m" required />

        <div className="grid gap-4 sm:grid-cols-2">
          <Selector label="Categoría" name="categoria_id" defaultValue={producto?.categoria_id ?? ""}>
            <option value="">Sin categoría</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </Selector>
          <Selector label="Se vende por" name="unidad" defaultValue={producto?.unidad ?? "unidad"}>
            {unidades.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </Selector>
        </div>
        {!categorias.length && (
          <p className="-mt-2 text-xs text-suave">
            Aún no tienes categorías. <Link href="/categorias" className="underline">Crear una</Link>
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Campo label="Precio de venta" name="precio_venta" inputMode="decimal" defaultValue={producto?.precio_venta} placeholder="0.00" required />
          <Campo
            label="Precio de costo (opcional)"
            name="precio_costo"
            inputMode="decimal"
            defaultValue={producto?.precio_costo ?? ""}
            placeholder="Cuánto te cuesta a ti"
            ayuda="Sirve para calcular tu ganancia"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {!editando && (
            <div className="flex gap-2">
              <Campo label="Stock inicial" name="stock_inicial" inputMode="decimal" placeholder="0" className="min-w-0 flex-1" />
              {sucursales.length > 1 && (
                <Selector label="En sucursal" name="sucursal_id" defaultValue={sucursalPorDefecto} className="min-w-0 flex-1">
                  {sucursales.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </Selector>
              )}
            </div>
          )}
          <Campo
            label="Avisar cuando el stock baje de"
            name="stock_minimo"
            inputMode="decimal"
            defaultValue={producto?.stock_minimo ?? ""}
            placeholder="0"
          />
        </div>

        <div>
          <span className="mb-1.5 block text-sm font-medium">Etiqueta QR (opcional)</span>
          <input type="hidden" name="codigo_qr" value={codigoQr} />
          <div className="flex flex-wrap items-center gap-2">
            {codigoQr && (
              <span className="flex items-center gap-1.5 text-sm text-salvia-fuerte">
                <CircleCheck className="size-4" /> Etiqueta cargada
              </span>
            )}
            <BotonLeerQr onCodigo={setCodigoQr} texto={codigoQr ? "Cambiar etiqueta" : "Subir foto del QR"} />
            {codigoQr && (
              <button type="button" onClick={() => setCodigoQr("")} className="px-2 text-sm text-suave hover:text-peligro">
                Quitar
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-suave">
            ¿El producto tiene una etiqueta QR pegada? Sácale una foto y así lo encontrarás con solo escanearla.
          </p>
        </div>

        <Campo
          label="Otros nombres (opcional)"
          name="alias"
          defaultValue={producto?.alias.join(", ")}
          placeholder="Ej: tela tomé, oveja 50"
          ayuda="Separados por coma. Ayudan al asistente de voz a reconocer el producto."
        />

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Descripción (opcional)</span>
          <textarea
            name="descripcion"
            rows={2}
            defaultValue={producto?.descripcion ?? ""}
            className="w-full rounded-xl border border-linea bg-white px-3.5 py-2.5 text-sm outline-none focus:border-oscuro"
          />
        </label>

        <MensajeError mensaje={estado?.error} />

        <div className="flex flex-wrap gap-2 pt-2">
          <Boton type="submit" disabled={pendiente}>
            {pendiente ? "Guardando..." : editando ? "Guardar cambios" : "Crear producto"}
          </Boton>
          {!editando && (
            <Boton type="submit" name="seguir" value="1" variante="secundario" disabled={pendiente}>
              Crear y agregar otro
            </Boton>
          )}
          <Link href={producto ? `/productos/${producto.id}` : "/productos"} className="px-4 py-2.5 text-sm text-suave hover:text-tinta">
            Cancelar
          </Link>
        </div>
      </div>
    </form>
  );
}
