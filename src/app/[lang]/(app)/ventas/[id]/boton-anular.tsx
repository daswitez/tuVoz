"use client";

import { useState, useTransition } from "react";
import { Undo2 } from "lucide-react";
import { Boton, MensajeError } from "@/components/ui";
import { useI18n } from "@/i18n/cliente";
import { anularVenta } from "../actions";

export function BotonAnular({ id }: { id: string }) {
  const { t } = useI18n();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string>();

  return (
    <div className="space-y-2">
      <Boton
        variante="peligro"
        disabled={pendiente}
        onClick={() => {
          if (!confirm(t.ventas.confirmarAnular)) return;
          iniciar(async () => {
            const r = await anularVenta(id);
            if (r.error) setError(r.error);
          });
        }}
      >
        <Undo2 className="size-4" /> {pendiente ? t.ventas.anulando : t.ventas.anular}
      </Boton>
      <MensajeError mensaje={error} />
    </div>
  );
}
