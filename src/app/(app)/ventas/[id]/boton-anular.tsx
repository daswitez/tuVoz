"use client";

import { useState, useTransition } from "react";
import { Undo2 } from "lucide-react";
import { Boton, MensajeError } from "@/components/ui";
import { anularVenta } from "../actions";

export function BotonAnular({ id }: { id: string }) {
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string>();

  return (
    <div className="space-y-2">
      <Boton
        variante="peligro"
        disabled={pendiente}
        onClick={() => {
          if (!confirm("¿Anular esta venta? El stock de los productos se devolverá.")) return;
          iniciar(async () => {
            const r = await anularVenta(id);
            if (r.error) setError(r.error);
          });
        }}
      >
        <Undo2 className="size-4" /> {pendiente ? "Anulando..." : "Anular venta"}
      </Boton>
      <MensajeError mensaje={error} />
    </div>
  );
}
