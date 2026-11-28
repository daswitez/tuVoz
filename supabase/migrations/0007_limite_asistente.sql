-- =====================================================================
-- Límite de uso del asistente de IA (chat y voz).
-- Cada mensaje cuesta dinero: esto evita que una cuenta (o un script con una
-- sesión robada) dispare miles de peticiones. Los límites son holgados para el
-- uso normal de un comercio; los números los decide el servidor.
--
-- Ejecutar una vez en Supabase → SQL Editor.
-- =====================================================================

create table if not exists public.limites_asistente (
  clave  text primary key,           -- "<user_id>:<tipo>"
  cuenta integer not null default 0,
  inicio timestamptz not null default now()
);

-- RLS activo y SIN políticas: nadie puede leer ni escribir la tabla directamente.
-- Solo la función de abajo (security definer) la toca.
alter table public.limites_asistente enable row level security;

-- Cuenta un uso del tipo indicado ("chat", "voz", "herramienta", "dia") para el
-- usuario logueado y devuelve 0 si está dentro del límite, o los segundos que
-- faltan para que se libere la ventana si ya lo pasó.
-- La clave sale de auth.uid(): un usuario solo puede gastar SU propio cupo.
create or replace function public.consumir_limite_asistente(p_tipo text, p_limite integer, p_ventana_segundos integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_cuenta integer;
  v_inicio timestamptz;
begin
  if v_uid is null then
    raise exception 'Debes iniciar sesión';
  end if;
  if p_tipo !~ '^[a-z]{1,20}$' or p_limite < 1 or p_ventana_segundos < 1 then
    raise exception 'Parámetros inválidos';
  end if;

  insert into public.limites_asistente as l (clave, cuenta, inicio)
  values (v_uid::text || ':' || p_tipo, 1, now())
  on conflict (clave) do update
    set cuenta = case when l.inicio < now() - make_interval(secs => p_ventana_segundos) then 1 else l.cuenta + 1 end,
        inicio = case when l.inicio < now() - make_interval(secs => p_ventana_segundos) then now() else l.inicio end
  returning cuenta, inicio into v_cuenta, v_inicio;

  if v_cuenta <= p_limite then
    return 0;
  end if;
  return greatest(1, ceil(extract(epoch from (v_inicio + make_interval(secs => p_ventana_segundos) - now())))::integer);
end;
$$;

revoke all on function public.consumir_limite_asistente(text, integer, integer) from public, anon;
grant execute on function public.consumir_limite_asistente(text, integer, integer) to authenticated;

-- Limpieza opcional (correr de vez en cuando o con pg_cron):
-- delete from public.limites_asistente where inicio < now() - interval '2 days';
