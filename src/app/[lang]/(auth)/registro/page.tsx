"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useFormAccion } from "@/components/use-form-accion";
import { useI18n } from "@/i18n/cliente";
import { registrarse } from "../actions";
import { Boton, Campo, MensajeError } from "@/components/ui";

export default function RegistroPage() {
  return (
    <Suspense>
      <FormRegistro />
    </Suspense>
  );
}

function FormRegistro() {
  const { t } = useI18n();
  const [estado, onSubmit, pendiente] = useFormAccion(registrarse);
  const next = useSearchParams().get("next") ?? "";
  const conNext = next ? `?next=${encodeURIComponent(next)}` : "";

  if (estado?.ok) {
    return (
      <div className="text-center">
        <h1 className="text-xl font-semibold">{t.auth.revisaCorreo}</h1>
        <p className="mt-2 text-sm text-suave">{t.auth.enviamosEnlace}</p>
        <Link href={`/login${conNext}`} className="mt-6 inline-block text-sm font-medium underline">
          {t.auth.volverALogin}
        </Link>
      </div>
    );
  }

  return (
    <>
      <h1 className="text-xl font-semibold">{t.auth.crearCuenta}</h1>
      <p className="mb-6 text-sm text-suave">{t.auth.despuesPodras}</p>
      <form onSubmit={onSubmit} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <Campo
          label={t.auth.tuNombre}
          name="nombre"
          placeholder={t.auth.ejemploNombre}
          autoComplete="name"
          required
          ayuda={t.auth.asiTeVera}
        />
        <Campo label={t.comun.email} name="email" type="email" autoComplete="email" required />
        <Campo label={t.comun.contrasena} name="password" type="password" autoComplete="new-password" minLength={6} required />
        <MensajeError mensaje={estado?.error} />
        <Boton type="submit" disabled={pendiente} className="w-full">
          {pendiente ? t.auth.creandoCuenta : t.auth.crearCuenta}
        </Boton>
      </form>
      <p className="mt-6 text-center text-sm text-suave">
        {t.auth.yaTienesCuenta}{" "}
        <Link href={`/login${conNext}`} className="font-medium text-tinta underline">
          {t.auth.iniciarSesion}
        </Link>
      </p>
    </>
  );
}
