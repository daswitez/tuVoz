export type Rol = "dueno" | "admin" | "empleado";

/** Orden en que se muestran los cargos. Nombres y descripciones: diccionario (t.roles). */
export const ROLES: Rol[] = ["dueno", "admin", "empleado"];

/** Monedas disponibles. El nombre visible está en el diccionario (t.monedas). */
export const MONEDAS = ["BOB", "ARS", "CLP", "COP", "MXN", "PEN", "PYG", "UYU", "USD", "EUR"] as const;

export type Negocio = {
  id: string;
  nombre: string;
  moneda: string;
  permitir_stock_negativo: boolean;
};

export type Sucursal = {
  id: string;
  nombre: string;
  direccion: string | null;
  activa: boolean;
};

export type Categoria = {
  id: string;
  negocio_id: string;
  nombre: string;
  color: string | null;
};

export type Producto = {
  id: string;
  negocio_id: string;
  categoria_id: string | null;
  nombre: string;
  descripcion: string | null;
  alias: string[];
  unidad: string;
  precio_venta: number;
  precio_costo: number | null;
  stock: number;
  stock_minimo: number;
  foto_path: string | null;
  codigo_qr: string | null;
  activo: boolean;
  created_at: string;
};

export type Venta = {
  id: string;
  negocio_id: string;
  fecha: string;
  total: number;
  costo_total: number;
  costo_completo: boolean;
  nota: string | null;
  origen: "manual" | "chat" | "voz";
  estado: "completada" | "anulada";
};

export type VentaItem = {
  id: string;
  venta_id: string;
  producto_id: string | null;
  nombre_producto: string;
  unidad: string;
  cantidad: number;
  precio_unitario: number;
  costo_unitario: number | null;
  subtotal: number;
};

/** Estado devuelto por las server actions de formularios. */
export type EstadoForm = { error?: string; ok?: boolean } | undefined;

export const UNIDADES = ["unidad", "metro", "rollo", "kg", "gramo", "litro", "paquete", "caja", "docena"] as const;
