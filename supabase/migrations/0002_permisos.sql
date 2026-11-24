-- =====================================================================
-- Permisos explícitos para la API de datos.
-- Los proyectos nuevos de Supabase no exponen las tablas automáticamente.
-- Las políticas RLS siguen decidiendo QUÉ filas ve/modifica cada usuario;
-- esto solo habilita el acceso de usuarios logueados (rol "authenticated").
-- Se puede ejecutar más de una vez sin problema.
-- =====================================================================

grant usage on schema public to authenticated;

-- Lectura (filtrada por RLS)
grant select on
  public.perfiles, public.negocios, public.miembros, public.invitaciones,
  public.categorias, public.productos,
  public.ventas, public.venta_items, public.movimientos_inventario
to authenticated;

-- Escrituras directas permitidas (el resto va por funciones RPC)
grant update (nombre) on public.perfiles to authenticated;
grant update (nombre, moneda, permitir_stock_negativo) on public.negocios to authenticated;
grant delete on public.invitaciones to authenticated;
grant insert, update, delete on public.categorias, public.productos to authenticated;

-- Sin sesión: nada
revoke all on all tables in schema public from anon;

-- Funciones: por defecto Postgres da EXECUTE a PUBLIC (incluye anon). Se lo quitamos
-- y lo damos solo a usuarios logueados.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
