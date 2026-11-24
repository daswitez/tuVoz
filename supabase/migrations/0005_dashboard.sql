-- =====================================================================
-- Dashboard: todas las métricas de un periodo en una sola llamada.
-- Las fechas se agrupan en la zona horaria del negocio (no la del servidor).
-- =====================================================================

alter table public.negocios add column if not exists zona_horaria text not null default 'America/La_Paz';

-- p_periodo: 'hoy' (por hora) | '7d' | '30d' | 'mes' (por día) | '90d' (por semana)
-- p_sucursal_id: null = todas las sucursales a las que el usuario tiene acceso (RLS)
create or replace function public.resumen_dashboard(
  p_negocio_id  uuid,
  p_sucursal_id uuid default null,
  p_periodo     text default '7d'
)
returns jsonb
language plpgsql stable security invoker
set search_path = public
as $$
declare
  v_tz          text;
  v_hoy         date;
  v_desde       date;
  v_hasta       date;
  v_dias        int;
  v_prev_desde  date;
  v_agrupar     text;
  v_resultado   jsonb;
begin
  select zona_horaria into v_tz from public.negocios where id = p_negocio_id;
  if v_tz is null then
    raise exception 'Negocio no encontrado';
  end if;

  v_hoy := (now() at time zone v_tz)::date;
  v_hasta := v_hoy;
  case p_periodo
    when 'hoy' then v_desde := v_hoy;                              v_agrupar := 'hora';
    when '30d' then v_desde := v_hoy - 29;                         v_agrupar := 'dia';
    when 'mes' then v_desde := date_trunc('month', v_hoy)::date;   v_agrupar := 'dia';
    when '90d' then v_desde := v_hoy - 89;                         v_agrupar := 'semana';
    else            v_desde := v_hoy - 6;                          v_agrupar := 'dia';
  end case;
  v_dias := v_hasta - v_desde + 1;
  v_prev_desde := v_desde - v_dias;   -- periodo anterior de igual largo

  with base as (
    select v.id, v.total, v.costo_total, v.costo_completo, v.origen, v.sucursal_id, v.creado_por,
           (v.fecha at time zone v_tz) as fecha_local
    from public.ventas v
    where v.negocio_id = p_negocio_id
      and v.estado = 'completada'
      and (p_sucursal_id is null or v.sucursal_id = p_sucursal_id)
      and (v.fecha at time zone v_tz)::date between v_prev_desde and v_hasta
  ),
  actual as (select * from base where fecha_local::date >= v_desde),
  previo as (select * from base where fecha_local::date < v_desde),
  items as (
    select vi.*, p.categoria_id
    from public.venta_items vi
    join actual a on a.id = vi.venta_id
    left join public.productos p on p.id = vi.producto_id
  ),
  cubetas as (
    select g as inicio,
           case v_agrupar when 'hora' then g + interval '1 hour'
                          when 'semana' then g + interval '7 days'
                          else g + interval '1 day' end as fin
    from generate_series(
      case v_agrupar when 'semana' then date_trunc('week', v_desde::timestamp) else v_desde::timestamp end,
      case v_agrupar when 'hora' then v_hoy::timestamp + interval '23 hours' else v_hasta::timestamp end,
      case v_agrupar when 'hora' then interval '1 hour' when 'semana' then interval '7 days' else interval '1 day' end
    ) g
  )
  select jsonb_build_object(
    'periodo', p_periodo,
    'agrupar', v_agrupar,
    'desde', v_desde,
    'hasta', v_hasta,
    'hora_actual', extract(hour from (now() at time zone v_tz))::int,
    'actual', (
      select jsonb_build_object(
        'ventas', count(*),
        'total', coalesce(sum(total), 0),
        'ganancia', coalesce(sum(total - costo_total) filter (where costo_completo), 0),
        'ventas_con_costo', count(*) filter (where costo_completo)
      ) from actual
    ),
    'previo', (
      select jsonb_build_object(
        'ventas', count(*),
        'total', coalesce(sum(total), 0),
        'ganancia', coalesce(sum(total - costo_total) filter (where costo_completo), 0),
        'ventas_con_costo', count(*) filter (where costo_completo)
      ) from previo
    ),
    'serie', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'inicio', c.inicio,
               'total', coalesce((select sum(a.total) from actual a where a.fecha_local >= c.inicio and a.fecha_local < c.fin), 0),
               'ventas', (select count(*) from actual a where a.fecha_local >= c.inicio and a.fecha_local < c.fin)
             ) order by c.inicio), '[]'::jsonb)
      from cubetas c
    ),
    'categorias', (
      select coalesce(jsonb_agg(x order by (x->>'total')::numeric desc), '[]'::jsonb) from (
        select jsonb_build_object('nombre', coalesce(cat.nombre, 'Sin categoría'), 'total', sum(i.subtotal)) as x
        from items i left join public.categorias cat on cat.id = i.categoria_id
        group by coalesce(cat.nombre, 'Sin categoría')
        order by sum(i.subtotal) desc
      ) t
    ),
    'productos', (
      select coalesce(jsonb_agg(x order by (x->>'total')::numeric desc), '[]'::jsonb) from (
        select jsonb_build_object('nombre', i.nombre_producto, 'unidad', min(i.unidad),
                                  'cantidad', sum(i.cantidad), 'total', sum(i.subtotal)) as x
        from items i
        group by i.nombre_producto
        order by sum(i.subtotal) desc
        limit 8
      ) t
    ),
    'sucursales', (
      select coalesce(jsonb_agg(x order by (x->>'total')::numeric desc), '[]'::jsonb) from (
        select jsonb_build_object('nombre', s.nombre, 'total', sum(a.total), 'ventas', count(*)) as x
        from actual a join public.sucursales s on s.id = a.sucursal_id
        group by s.nombre
        order by sum(a.total) desc
      ) t
    ),
    'vendedores', (
      select coalesce(jsonb_agg(x order by (x->>'total')::numeric desc), '[]'::jsonb) from (
        select jsonb_build_object('nombre', coalesce(pf.nombre, '—'), 'total', sum(a.total), 'ventas', count(*)) as x
        from actual a left join public.perfiles pf on pf.id = a.creado_por
        group by coalesce(pf.nombre, '—')
        order by sum(a.total) desc
        limit 8
      ) t
    ),
    'origen', (
      select jsonb_build_object(
        'manual', count(*) filter (where origen = 'manual'),
        'chat',   count(*) filter (where origen = 'chat'),
        'voz',    count(*) filter (where origen = 'voz')
      ) from actual
    )
  ) into v_resultado;

  return v_resultado;
end;
$$;

revoke execute on function public.resumen_dashboard(uuid, uuid, text) from public, anon;
grant execute on function public.resumen_dashboard(uuid, uuid, text) to authenticated;
grant update (zona_horaria) on public.negocios to authenticated;

notify pgrst, 'reload schema';
