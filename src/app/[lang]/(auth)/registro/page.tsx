"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useFormAccion } from "@/components/use-form-accion";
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
  const [estado, onSubmit, pendiente] = useFormAccion(registrarse);
  const next = useSearchParams().get("next") ?? "";
  const conNext = next ? `?next=${encodeURIComponent(next)}` : "";

  if (estado?.ok) {
    return (
      <div className="text-center">
        <h1 className="text-xl font-semibold">Revisa tu correo</h1>
        <p className="mt-2 text-sm text-suave">Te enviamos un enlace para confirmar tu cuenta.</p>
        <Link href={`/login${conNext}`} className="mt-6 inline-block text-sm font-medium underline">
          Volver a iniciar sesión
        </Link>
      </div>
    );
  }

  return (
    <>
      <h1 className="text-xl font-semibold">Crear cuenta</h1>
      <p className="mb-6 text-sm text-suave">Después podrás crear tu negocio o unirte a uno</p>
      <form onSubmit={onSubmit} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <Campo label="Tu nombre" name="nombre" placeholder="Ej: José Pérez" autoComplete="name" required ayuda="Así te verá tu equipo" />
        <Campo label="Email" name="email" type="email" autoComplete="email" required />
        <Campo label="Contraseña" name="password" type="password" autoComplete="new-password" minLength={6} required />
        <MensajeError mensaje={estado?.error} />
        <Boton type="submit" disabled={pendiente} className="w-full">
          {pendiente ? "Creando..." : "Crear cuenta"}
        </Boton>
      </form>
      <p className="mt-6 text-center text-sm text-suave">
        ¿Ya tienes cuenta?{" "}
        <Link href={`/login${conNext}`} className="font-medium text-tinta underline">
          Iniciar sesión
        </Link>
      </p>
    </>
  );
}
