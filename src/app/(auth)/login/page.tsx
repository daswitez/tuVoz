"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useFormAccion } from "@/components/use-form-accion";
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
  const [estado, onSubmit, pendiente] = useFormAccion(iniciarSesion);
  const next = useSearchParams().get("next") ?? "";
  const conNext = next ? `?next=${encodeURIComponent(next)}` : "";

  return (
    <>
      <h1 className="text-xl font-semibold">Iniciar sesión</h1>
      <p className="mb-6 text-sm text-suave">
        {next.startsWith("/unirse") ? "Inicia sesión para unirte al negocio" : "Entra para ver tu negocio"}
      </p>
      <form onSubmit={onSubmit} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <Campo label="Email" name="email" type="email" autoComplete="email" required />
        <Campo label="Contraseña" name="password" type="password" autoComplete="current-password" required />
        <MensajeError mensaje={estado?.error} />
        <Boton type="submit" disabled={pendiente} className="w-full">
          {pendiente ? "Entrando..." : "Entrar"}
        </Boton>
      </form>
      <p className="mt-6 text-center text-sm text-suave">
        ¿No tienes cuenta?{" "}
        <Link href={`/registro${conNext}`} className="font-medium text-tinta underline">
          Crear cuenta
        </Link>
      </p>
    </>
  );
}
