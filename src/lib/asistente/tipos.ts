/** Tipos compartidos entre el servidor y el panel del asistente (sin dependencias de servidor). */

export type Origen = "chat" | "voz";

/** QR de un producto para mostrar en pantalla durante la venta. */
export type QrProducto = { producto_id: string; nombre: string; codigo: string };

export type Propuesta =
  | {
      tipo: "venta";
      sucursal: { id: string; nombre: string };
      items: {
        producto_id: string;
        nombre: string;
        unidad: string;
        cantidad: number;
        precio_unitario: number;
        subtotal: number;
      }[];
      total: number;
      nota?: string | null;
    }
  | {
      tipo: "traspaso";
      producto: { id: string; nombre: string; unidad: string };
      cantidad: number;
      origen: { id: string; nombre: string };
      destino: { id: string; nombre: string };
      nota?: string | null;
    }
  | {
      tipo: "entrada";
      producto: { id: string; nombre: string; unidad: string };
      cantidad: number;
      sucursal: { id: string; nombre: string };
      nota?: string | null;
    }
  | {
      tipo: "producto";
      nombre: string;
      unidad: string;
      precio_venta: number;
      precio_costo: number | null;
      categoria: { id: string; nombre: string } | null;
      stock_inicial: number;
      stock_minimo: number;
      alias: string[];
      sucursal: { id: string; nombre: string } | null;
    }
  | {
      tipo: "anulacion";
      venta: { id: string; total: number; fecha: string; resumen: string };
    };

export type Ejecutada = {
  ok: boolean;
  mensaje: string;
  enlace?: string;
  /** Texto del enlace (por defecto "Ver"). */
  textoEnlace?: string;
  /** Lo que todavía falta completar (ej: al crear un producto: foto, QR). */
  aviso?: string;
};

/** Lo que devuelve una herramienta: datos para el modelo + cambios para la UI. */
export type ResultadoHerramienta = {
  /** Respuesta que ve el modelo. */
  respuesta: Record<string, unknown>;
  /** Nueva propuesta pendiente (undefined = sin cambios, null = se limpió). */
  pendiente?: Propuesta | null;
  /** Acción que se acaba de ejecutar (para mostrarla en el panel). */
  ejecutada?: Ejecutada;
  /** Opciones para que el usuario elija tocando (desambiguación). */
  opciones?: { id: string; texto: string }[];
  /** QR a mostrar en pantalla (undefined = sin cambios, null = ocultar). */
  qr?: QrProducto[] | null;
};
