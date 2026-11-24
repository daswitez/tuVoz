-- =====================================================================
-- Búsqueda de productos para el asistente
-- Tolerante a tildes, mayúsculas, errores de tipeo y palabras sueltas;
-- busca en el nombre y en los "otros nombres" (alias).
-- =====================================================================

create extension if not exists unaccent with schema extensions;

-- Minúsculas y sin tildes ("Tomé" → "tome")
create or replace function public.normalizar(p_texto text)
returns text
language sql immutable parallel safe
set search_path = public, extensions
as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p_texto, '')));
$$;

create index if not exists productos_nombre_normalizado_trgm
  on public.productos using gin (public.normalizar(nombre) gin_trgm_ops);

-- SECURITY INVOKER: respeta RLS (solo ve productos de negocios del usuario).
create or replace function public.buscar_productos(
  p_negocio_id  uuid,
  p_texto       text,
  p_sucursal_id uuid default null,
  p_limite      int default 8
)
returns table (
  id             uuid,
  nombre         text,
  unidad         text,
  precio_venta   numeric,
  alias          text[],
  categoria      text,
  stock_sucursal numeric,
  stock_total    numeric,
  puntaje        real
)
language sql stable security invoker
set search_path = public, extensions
as $$
  with q as (select public.normalizar(p_texto) as t)
  select p.id, p.nombre, p.unidad, p.precio_venta, p.alias, c.nombre,
         coalesce(ss.stock, 0), p.stock,
         greatest(
           similarity(public.normalizar(p.nombre), q.t),
           word_similarity(q.t, public.normalizar(p.nombre)),
           coalesce((
             select max(greatest(similarity(public.normalizar(a), q.t), word_similarity(q.t, public.normalizar(a))))
             from unnest(p.alias) a
           ), 0)
         )::real as puntaje
  from public.productos p
  cross join q
  left join public.categorias c on c.id = p.categoria_id
  left join public.stock_sucursal ss on ss.producto_id = p.id and ss.sucursal_id = p_sucursal_id
  where p.negocio_id = p_negocio_id and p.activo
  order by puntaje desc, p.nombre
  limit greatest(1, least(coalesce(p_limite, 8), 20));
$$;

revoke execute on function public.normalizar(text) from public, anon;
revoke execute on function public.buscar_productos(uuid, text, uuid, int) from public, anon;
grant execute on function public.normalizar(text) to authenticated;
grant execute on function public.buscar_productos(uuid, text, uuid, int) to authenticated;

-- Refrescar el caché de la API para que vea la función nueva
notify pgrst, 'reload schema';
