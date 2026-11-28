import { Store } from "lucide-react";
import { obtenerI18n } from "@/i18n/servidor";
import { SelectorIdioma } from "@/components/selector-idioma";

export default async function InicioLayout({ children }: { children: React.ReactNode }) {
  const { t } = await obtenerI18n();
  return (
    <main className="min-h-dvh bg-fondo px-4 py-10">
      <div className="mx-auto w-full max-w-3xl">
        <div className="mb-8 flex items-center justify-center gap-2 text-tinta">
          <span className="grid size-10 place-items-center rounded-xl bg-oscuro text-white">
            <Store className="size-5" />
          </span>
          <span className="text-xl font-semibold">{t.app.nombre}</span>
        </div>
        {children}
        <SelectorIdioma className="mt-6 justify-center" />
      </div>
    </main>
  );
}
