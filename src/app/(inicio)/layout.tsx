import { Store } from "lucide-react";

export default function InicioLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh bg-fondo px-4 py-10">
      <div className="mx-auto w-full max-w-3xl">
        <div className="mb-8 flex items-center justify-center gap-2 text-tinta">
          <span className="grid size-10 place-items-center rounded-xl bg-oscuro text-white">
            <Store className="size-5" />
          </span>
          <span className="text-xl font-semibold">Comerciantes</span>
        </div>
        {children}
      </div>
    </main>
  );
}
