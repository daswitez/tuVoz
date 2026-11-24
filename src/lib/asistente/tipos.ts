/** Tipos compartidos entre el servidor y el panel del asistente (sin dependencias de servidor). */

export type Origen = "chat" | "voz";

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
      tipo: "anulacion";
      venta: { id: string; total: number; fecha: string; resumen: string };
    };

export type Ejecutada = { ok: boolean; mensaje: string; enlace?: string };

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
};
