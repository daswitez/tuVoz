"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useFormAccion } from "@/components/use-form-accion";
import { useI18n } from "@/i18n/cliente";
import { iniciarSesion } from "../actions";
import { Boton, Campo, MensajeError } from "@/components/ui";

export default function LoginPage() {
  return (
    <Suspense>
      <FormLogin />
    </Suspense>
  );
}

function FormLogin() {
  const { t } = useI18n();
  const [estado, onSubmit, pendiente] = useFormAccion(iniciarSesion);
  const params = useSearchParams();
  const next = params.get("next") ?? "";
  const conNext = next ? `?next=${encodeURIComponent(next)}` : "";
  const errorConfirmacion = params.get("error") === "confirmacion";

  return (
    <>
      <h1 className="text-xl font-semibold">{t.auth.iniciarSesion}</h1>
      <p className="mb-6 text-sm text-suave">{next.startsWith("/unirse") ? t.auth.entraParaUnirte : t.auth.entraParaVer}</p>
      <form onSubmit={onSubmit} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <Campo label={t.comun.email} name="email" type="email" autoComplete="email" required />
        <Campo label={t.comun.contrasena} name="password" type="password" autoComplete="current-password" required />
        <MensajeError mensaje={estado?.error ?? (errorConfirmacion ? t.auth.errorConfirmacion : undefined)} />
        <Boton type="submit" disabled={pendiente} className="w-full">
          {pendiente ? t.auth.entrando : t.auth.entrar}
        </Boton>
      </form>
      <p className="mt-6 text-center text-sm text-suave">
        {t.auth.sinCuenta}{" "}
        <Link href={`/registro${conNext}`} className="font-medium text-tinta underline">
          {t.auth.crearCuenta}
        </Link>
      </p>
    </>
  );
}
