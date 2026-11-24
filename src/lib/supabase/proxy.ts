import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_KEY, SUPABASE_URL } from "./env";

const RUTAS_PUBLICAS = ["/login", "/registro", "/auth"];

/** Refresca la sesión de Supabase y protege las rutas privadas. */
export async function actualizarSesion(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const logueado = Boolean(data?.claims);
  const ruta = request.nextUrl.pathname;
  const esPublica = RUTAS_PUBLICAS.some((r) => ruta === r || ruta.startsWith(r + "/"));

  if (!logueado && !esPublica) {
    // Recordar a dónde iba (ej: /unirse?codigo=XXXX desde un QR)
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    if (ruta !== "/") url.searchParams.set("next", ruta + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  if (logueado && (ruta === "/login" || ruta === "/registro")) {
    const next = request.nextUrl.searchParams.get("next");
    const url = request.nextUrl.clone();
    url.search = "";
    url.pathname = next?.startsWith("/") && !next.startsWith("//") ? next.split("?")[0] : "/";
    if (next?.includes("?")) url.search = next.slice(next.indexOf("?"));
    return NextResponse.redirect(url);
  }

  return response;
}
