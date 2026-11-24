-- =====================================================================
-- DATOS DE DEMOSTRACIÓN para ver el dashboard con contenido.
-- Crea en tu primer negocio (su primera sucursal): 3 categorías, 6 productos
-- y ~150 ventas repartidas en los últimos 90 días, todo marcado "(demo)".
-- Se borra con borrar_demo.sql.
-- =====================================================================
do $$
declare
  v_negocio  uuid;
  v_sucursal uuid;
  v_usuario  uuid;
  v_tz       text;
  v_id       uuid;
  v_cat      uuid[] := '{}';
  v_prod     uuid[] := '{}';
  v_nombres  text[]    := array['Tela oveja tomé 50 m (demo)', 'Tela oveja tomé 25 m (demo)', 'Hilo algodón blanco (demo)',
                                'Hilo poliéster negro (demo)', 'Botón madera 2 cm (demo)', 'Cierre metálico 20 cm (demo)'];
  v_unidad   text[]    := array['rollo', 'rollo', 'unidad', 'unidad', 'docena', 'unidad'];
  v_precio   numeric[] := array[350, 190, 25, 18, 4.5, 60];
  v_costo    numeric[] := array[250, 130, 15, 11, 2, 38];
  v_cat_de   int[]     := array[1, 1, 2, 2, 3, 3];
  v_peso     int[]     := array[3, 4, 6, 5, 8, 3];   -- qué tan seguido se vende cada uno
  v_dia      date;
  v_venta    uuid;
  v_total    numeric;
  v_costo_t  numeric;
  i int; j int; k int; n int; p int; cant numeric; suma_pesos int;
begin
  select n.id, n.creado_por, n.zona_horaria into v_negocio, v_usuario, v_tz
  from public.negocios n order by n.created_at limit 1;
  select id into v_sucursal from public.sucursales where negocio_id = v_negocio and activa order by created_at limit 1;
  if v_negocio is null or v_sucursal is null then
    raise exception 'No hay negocio o sucursal';
  end if;

  -- Categorías
  for k in 1..3 loop
    insert into public.categorias (negocio_id, nombre, color)
    values (v_negocio, (array['Telas (demo)', 'Hilos (demo)', 'Mercería (demo)'])[k], (array['#c6d1b8', '#f4d98c', '#a9abf5'])[k])
    returning id into v_id;
    v_cat := v_cat || v_id;
  end loop;

  -- Productos con stock de sobra en la sucursal
  for k in 1..6 loop
    insert into public.productos (negocio_id, categoria_id, nombre, unidad, precio_venta, precio_costo, stock, stock_minimo, creado_por)
    values (v_negocio, v_cat[v_cat_de[k]], v_nombres[k], v_unidad[k], v_precio[k], v_costo[k], 500, case when k = 6 then 600 else 5 end, v_usuario)
    returning id into v_id;
    v_prod := v_prod || v_id;
    insert into public.stock_sucursal (producto_id, sucursal_id, negocio_id, stock) values (v_id, v_sucursal, v_negocio, 500);
  end loop;

  select sum(x) into suma_pesos from unnest(v_peso) x;

  -- Ventas: más los fines de semana y con leve tendencia al alza
  for v_dia in select generate_series((now() at time zone v_tz)::date - 89, (now() at time zone v_tz)::date, interval '1 day')::date loop
    n := floor(random() * 3 + (case when extract(isodow from v_dia) in (5, 6) then 2 else 0 end)
               + (90 - ((now() at time zone v_tz)::date - v_dia)) / 45.0)::int;
    for i in 1..n loop
      insert into public.ventas (negocio_id, sucursal_id, creado_por, fecha, origen)
      values (v_negocio, v_sucursal, v_usuario,
              (v_dia + make_interval(hours => 9 + floor(random() * 10)::int, mins => floor(random() * 60)::int)) at time zone v_tz,
              (array['manual', 'manual', 'manual', 'chat', 'voz'])[1 + floor(random() * 5)::int])
      returning id into v_venta;

      v_total := 0;
      v_costo_t := 0;
      for k in 1..(1 + floor(random() * 2)::int) loop
        -- producto al azar según su peso
        p := floor(random() * suma_pesos)::int;
        for j in 1..6 loop
          p := p - v_peso[j];
          if p < 0 then p := j; exit; end if;
        end loop;
        cant := case when v_unidad[p] = 'rollo' then 1 + floor(random() * 2) else 1 + floor(random() * 6) end;
        insert into public.venta_items (venta_id, producto_id, nombre_producto, unidad, cantidad, precio_unitario, costo_unitario)
        values (v_venta, v_prod[p], v_nombres[p], v_unidad[p], cant, v_precio[p], v_costo[p]);
        v_total := v_total + cant * v_precio[p];
        v_costo_t := v_costo_t + cant * v_costo[p];
      end loop;

      update public.ventas set total = v_total, costo_total = v_costo_t, costo_completo = true where id = v_venta;
    end loop;
  end loop;
end $$;

select (select nombre from public.negocios order by created_at limit 1) as negocio, count(*) as ventas_demo
from public.ventas v
where exists (select 1 from public.venta_items vi where vi.venta_id = v.id and vi.nombre_producto like '%(demo)');
