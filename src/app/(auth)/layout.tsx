import { Store } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-fondo px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center justify-center gap-2 text-tinta">
          <span className="grid size-10 place-items-center rounded-xl bg-oscuro text-white">
            <Store className="size-5" />
          </span>
          <span className="text-xl font-semibold">Comerciantes</span>
        </div>
        <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5">{children}</div>
      </div>
    </main>
  );
}
