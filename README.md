# Comerciantes — web

App de inventario y ventas para comerciantes, con asistente de voz (fases siguientes).
Next.js 16 (App Router, Cache Components) + TypeScript + Tailwind + Supabase.

## Puesta en marcha

1. **Crear proyecto en Supabase** (https://supabase.com → New project).
2. **Ejecutar el esquema**: Supabase → SQL Editor → pegar todo
   `supabase/migrations/0001_esquema_inicial.sql` → Run.
   Crea tablas, políticas RLS, funciones (`registrar_venta`, `anular_venta`, `mover_stock`)
   y el bucket `productos` para las fotos.
3. **Variables de entorno**: copiar `.env.example` a `.env.local` y completar con
   Project Settings → API (URL y *publishable key*).
4. **Desactivar confirmación de correo** (por ahora): Authentication → Sign In / Providers → Email → desactivar
   *Confirm email* → Save.
   Si lo dejas activo, agrega `http://localhost:3000/auth/confirm` en
   Authentication → URL Configuration → Redirect URLs.
5. `npm install` y `npm run dev` → http://localhost:3000

## Estructura

```
src/
  proxy.ts                    protege rutas y refresca la sesión (antes "middleware")
  lib/
    contexto.ts               usuario + negocio actual (por request)
    supabase/                 clientes de servidor y proxy
    tipos.ts, formato.ts
  components/                 UI compartida y navegación
  app/
    (auth)/                   login, registro
    (app)/                    dashboard, productos, categorías, ventas
supabase/migrations/          SQL del esquema
```

## Idiomas (es · en · pt)

- Las URLs no llevan prefijo (`/ventas`). El proxy elige el idioma (cookie `idioma` o el navegador)
  y reescribe por dentro a `/{idioma}/ventas`, donde viven las páginas (`src/app/[lang]`).
- Textos en `src/i18n/diccionarios/` (`es.ts` define la forma; `en.ts` y `pt.ts` deben tener las mismas claves).
  Server Components: `obtenerI18n()`. Server Actions: `i18nAccion()`. Cliente: `useI18n()`.
- Los errores de las funciones SQL vienen en español y se traducen con `traducirErrorBd`.
- El asistente responde en el idioma de la interfaz.

## Seguridad del asistente

- Ejecutar `supabase/migrations/0007_limite_asistente.sql`: límite por usuario guardado en Postgres
  (si falta, el servidor usa un límite en memoria, más débil). Valores ajustables con
  `IA_CHAT_POR_MINUTO`, `IA_CHAT_POR_DIA`, `IA_VOZ_POR_10_MIN`, `IA_VOZ_POR_DIA`, `IA_HERRAMIENTAS_POR_MINUTO`.
- El historial y las propuestas que manda el navegador se validan (`src/lib/asistente/validacion.ts`).
- Las instrucciones limitan al asistente a temas del negocio y lo protegen de inyección de instrucciones.

## Decisiones

- **Stock solo cambia vía funciones SQL** (`registrar_venta`, `anular_venta`, `mover_stock`),
  que además dejan un registro en `movimientos_inventario`. Así ventas manuales y del
  asistente de voz usan exactamente la misma lógica.
- **Las ventas guardan copia** del nombre, precio y costo del producto en ese momento.
- **Precio de costo opcional**: la ganancia se calcula solo con ventas cuyos productos tienen costo.
- **Unidad por producto** (unidad, metro, rollo, kg...) y cantidades decimales: sirve tanto
  para "2 rollos de 50 m" como para "3,5 metros".
- **Equipo y cargos**: al registrarse el usuario no tiene negocio; en `/bienvenida` crea uno (queda como
  **dueño**) o se une con un **código o QR** (`/unirse?codigo=XXXX`). En `/equipo` el dueño/admin
  genera invitaciones y cambia cargos: dueño (todo), administrador (productos, stock, equipo),
  empleado (vende y registra mercadería que llega). Cada venta y movimiento guarda quién lo hizo.
- Eliminar un producto es baja lógica (`activo = false`), para no romper ventas pasadas.
