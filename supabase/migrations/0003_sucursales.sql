-- =====================================================================
-- Sucursales
--  * El catálogo (productos, precios, categorías) es del negocio.
--  * El STOCK es por sucursal (stock_sucursal). productos.stock = total de todas.
--  * Ventas y movimientos quedan registrados en una sucursal.
--  * Un miembro puede estar asignado a una sucursal (empleados) o a todas (null).
--  * Traspasos de stock entre sucursales.
-- Los negocios existentes reciben una sucursal "Principal" con todo su stock.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------
create table public.sucursales (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  nombre      text not null check (length(trim(nombre)) > 0),
  direccion   text,
  activa      boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index sucursales_nombre_unico on public.sucursales(negocio_id, lower(nombre));

create table public.stock_sucursal (
  producto_id  uuid not null references public.productos(id) on delete cascade,
  sucursal_id  uuid not null references public.sucursales(id) on delete cascade,
  negocio_id   uuid not null references public.negocios(id) on delete cascade,
  stock        numeric(12,3) not null default 0,
  primary key (producto_id, sucursal_id)
);
create index stock_sucursal_sucursal_idx on public.stock_sucursal(sucursal_id);

-- Datos existentes → sucursal "Principal"
insert into public.sucursales (negocio_id, nombre)
select id, 'Principal' from public.negocios;

insert into public.stock_sucursal (producto_id, sucursal_id, negocio_id, stock)
select p.id, s.id, p.negocio_id, p.stock
from public.productos p
join public.sucursales s on s.negocio_id = p.negocio_id;

-- Columnas nuevas
alter table public.miembros     add column sucursal_id uuid references public.sucursales(id) on delete set null;
alter table public.invitaciones add column sucursal_id uuid references public.sucursales(id) on delete set null;
alter table public.ventas       add column sucursal_id uuid references public.sucursales(id);
alter table public.movimientos_inventario add column sucursal_id uuid references public.sucursales(id);

update public.ventas v set sucursal_id = s.id
from public.sucursales s where s.negocio_id = v.negocio_id and v.sucursal_id is null;
update public.movimientos_inventario m set sucursal_id = s.id
from public.sucursales s where s.negocio_id = m.negocio_id and m.sucursal_id is null;

alter table public.ventas alter column sucursal_id set not null;
alter table public.movimientos_inventario alter column sucursal_id set not null;
create index ventas_sucursal_fecha_idx on public.ventas(sucursal_id, fecha desc);

-- Nuevo tipo de movimiento: traspaso entre sucursales
alter table public.movimientos_inventario drop constraint movimientos_inventario_tipo_check;
alter table public.movimientos_inventario add constraint movimientos_inventario_tipo_check
  check (tipo in ('inicial', 'venta', 'entrada', 'ajuste', 'anulacion', 'traspaso'));

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
-- ¿Puede el usuario operar (vender, recibir mercadería) en esta sucursal?
create or replace function public.puede_operar(p_sucursal_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.sucursales s
    join public.miembros m on m.negocio_id = s.negocio_id and m.user_id = auth.uid()
    where s.id = p_sucursal_id
      and s.activa
      and (m.rol in ('dueno', 'admin') or m.sucursal_id is null or m.sucursal_id = s.id)
  );
$$;

-- Suma (o resta) stock de un producto en una sucursal y actualiza el total del producto.
-- Uso interno de otras funciones; devuelve el stock resultante EN LA SUCURSAL.
create or replace function public._sumar_stock(p_producto_id uuid, p_sucursal_id uuid, p_delta numeric)
returns numeric
language plpgsql security definer set search_path = public
as $$
declare
  v_nuevo numeric;
begin
  insert into public.stock_sucursal (producto_id, sucursal_id, negocio_id, stock)
  select p_producto_id, p_sucursal_id, p.negocio_id, p_delta from public.productos p where p.id = p_producto_id
  on conflict (producto_id, sucursal_id) do update set stock = public.stock_sucursal.stock + excluded.stock
  returning stock into v_nuevo;

  update public.productos set stock = stock + p_delta where id = p_producto_id;
  return v_nuevo;
end;
$$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.sucursales     enable row level security;
alter table public.stock_sucursal enable row level security;

create policy "sucursales: ver"       on public.sucursales for select using (public.es_miembro(negocio_id));
create policy "sucursales: gestionar" on public.sucursales for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));

create policy "stock_sucursal: ver" on public.stock_sucursal for select using (public.es_miembro(negocio_id));

-- ---------------------------------------------------------------------
-- crear_negocio: ahora crea también la sucursal "Principal"
-- ---------------------------------------------------------------------
create or replace function public.crear_negocio(p_nombre text, p_moneda text default 'BOB')
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión';
  end if;
  if length(trim(coalesce(p_nombre, ''))) < 2 then
    raise exception 'Escribe el nombre del negocio';
  end if;

  insert into public.negocios (nombre, moneda, creado_por)
  values (trim(p_nombre), coalesce(nullif(p_moneda, ''), 'BOB'), auth.uid())
  returning id into v_id;

  insert into public.miembros (negocio_id, user_id, rol) values (v_id, auth.uid(), 'dueno');
  insert into public.sucursales (negocio_id, nombre) values (v_id, 'Principal');
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Invitaciones: pueden asignar sucursal
-- ---------------------------------------------------------------------
drop function public.crear_invitacion(uuid, text, int, int);
create function public.crear_invitacion(
  p_negocio_id  uuid,
  p_rol         text default 'empleado',
  p_usos_max    int default 1,
  p_dias        int default 7,
  p_sucursal_id uuid default null
)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_codigo text;
begin
  if not public.es_admin(p_negocio_id) then
    raise exception 'Solo el dueño o un administrador puede invitar';
  end if;
  if p_rol not in ('admin', 'empleado') then
    raise exception 'Rol inválido';
  end if;
  if p_rol = 'admin' and public.rol_en(p_negocio_id) <> 'dueno' then
    raise exception 'Solo el dueño puede invitar administradores';
  end if;
  if p_sucursal_id is not null
     and not exists (select 1 from public.sucursales where id = p_sucursal_id and negocio_id = p_negocio_id) then
    raise exception 'Sucursal inválida';
  end if;

  loop
    v_codigo := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from public.invitaciones where codigo = v_codigo);
  end loop;

  insert into public.invitaciones (negocio_id, codigo, rol, usos_max, expira_en, creado_por, sucursal_id)
  values (p_negocio_id, v_codigo, p_rol, p_usos_max,
          now() + make_interval(days => greatest(coalesce(p_dias, 7), 1)), auth.uid(),
          case when p_rol = 'empleado' then p_sucursal_id end);

  return v_codigo;
end;
$$;

drop function public.ver_invitacion(text);
create function public.ver_invitacion(p_codigo text)
returns table (negocio_nombre text, rol text, valida boolean, ya_miembro boolean, sucursal_nombre text)
language sql stable security definer set search_path = public
as $$
  select n.nombre,
         i.rol,
         (i.expira_en > now() and (i.usos_max is null or i.usos < i.usos_max)),
         exists (select 1 from public.miembros m where m.negocio_id = i.negocio_id and m.user_id = auth.uid()),
         s.nombre
  from public.invitaciones i
  join public.negocios n on n.id = i.negocio_id
  left join public.sucursales s on s.id = i.sucursal_id
  where i.codigo = upper(trim(p_codigo));
$$;

create or replace function public.unirse_con_codigo(p_codigo text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_inv public.invitaciones%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión';
  end if;

  select * into v_inv from public.invitaciones where codigo = upper(trim(p_codigo)) for update;
  if not found then
    raise exception 'El código no existe';
  end if;

  if exists (select 1 from public.miembros where negocio_id = v_inv.negocio_id and user_id = auth.uid()) then
    return v_inv.negocio_id;
  end if;

  if v_inv.expira_en <= now() then
    raise exception 'El código expiró';
  end if;
  if v_inv.usos_max is not null and v_inv.usos >= v_inv.usos_max then
    raise exception 'El código ya fue usado';
  end if;

  insert into public.miembros (negocio_id, user_id, rol, sucursal_id)
  values (v_inv.negocio_id, auth.uid(), v_inv.rol, v_inv.sucursal_id);
  update public.invitaciones set usos = usos + 1 where id = v_inv.id;
  return v_inv.negocio_id;
end;
$$;

-- Asignar a un miembro a una sucursal (null = todas)
create or replace function public.asignar_sucursal(p_negocio_id uuid, p_user_id uuid, p_sucursal_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_mi_rol text := public.rol_en(p_negocio_id);
  v_rol    text;
begin
  if v_mi_rol is null or v_mi_rol not in ('dueno', 'admin') then
    raise exception 'No tienes permiso para asignar sucursales';
  end if;
  select rol into v_rol from public.miembros where negocio_id = p_negocio_id and user_id = p_user_id;
  if not found then
    raise exception 'Esa persona no es parte del negocio';
  end if;
  if v_mi_rol = 'admin' and v_rol <> 'empleado' and p_user_id <> auth.uid() then
    raise exception 'Solo el dueño puede asignar sucursal a administradores';
  end if;
  if p_sucursal_id is not null
     and not exists (select 1 from public.sucursales where id = p_sucursal_id and negocio_id = p_negocio_id) then
    raise exception 'Sucursal inválida';
  end if;

  update public.miembros set sucursal_id = p_sucursal_id where negocio_id = p_negocio_id and user_id = p_user_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Ventas por sucursal
-- ---------------------------------------------------------------------
drop function public.registrar_venta(uuid, jsonb, text, text);
create function public.registrar_venta(
  p_sucursal_id uuid,
  p_items       jsonb,
  p_nota        text default null,
  p_origen      text default 'manual'
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_negocio_id uuid;
  v_venta_id   uuid;
  v_item       jsonb;
  v_prod       public.productos%rowtype;
  v_disponible numeric;
  v_cantidad   numeric;
  v_precio     numeric;
  v_total      numeric := 0;
  v_costo      numeric := 0;
  v_costo_ok   boolean := true;
  v_permitir_negativo boolean;
  v_resultante numeric;
begin
  if not public.puede_operar(p_sucursal_id) then
    raise exception 'No puedes vender en esta sucursal' using errcode = '42501';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'La venta no tiene productos';
  end if;

  select s.negocio_id, n.permitir_stock_negativo into v_negocio_id, v_permitir_negativo
  from public.sucursales s join public.negocios n on n.id = s.negocio_id
  where s.id = p_sucursal_id;

  insert into public.ventas (negocio_id, sucursal_id, creado_por, nota, origen)
  values (v_negocio_id, p_sucursal_id, auth.uid(), p_nota, coalesce(p_origen, 'manual'))
  returning id into v_venta_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_cantidad := (v_item->>'cantidad')::numeric;
    if v_cantidad is null or v_cantidad <= 0 then
      raise exception 'Cantidad inválida';
    end if;

    select * into v_prod from public.productos
    where id = (v_item->>'producto_id')::uuid and negocio_id = v_negocio_id and activo
    for update;
    if not found then
      raise exception 'Producto no encontrado';
    end if;

    select coalesce((select stock from public.stock_sucursal
                     where producto_id = v_prod.id and sucursal_id = p_sucursal_id), 0)
    into v_disponible;

    if not v_permitir_negativo and v_disponible < v_cantidad then
      raise exception 'Stock insuficiente de "%" en esta sucursal: hay %, se piden %', v_prod.nombre, v_disponible, v_cantidad;
    end if;

    v_precio := coalesce((v_item->>'precio_unitario')::numeric, v_prod.precio_venta);

    insert into public.venta_items (venta_id, producto_id, nombre_producto, unidad, cantidad, precio_unitario, costo_unitario)
    values (v_venta_id, v_prod.id, v_prod.nombre, v_prod.unidad, v_cantidad, v_precio, v_prod.precio_costo);

    v_resultante := public._sumar_stock(v_prod.id, p_sucursal_id, -v_cantidad);

    insert into public.movimientos_inventario (negocio_id, sucursal_id, producto_id, tipo, cantidad, stock_resultante, venta_id, creado_por)
    values (v_negocio_id, p_sucursal_id, v_prod.id, 'venta', -v_cantidad, v_resultante, v_venta_id, auth.uid());

    v_total := v_total + round(v_cantidad * v_precio, 2);
    if v_prod.precio_costo is null then
      v_costo_ok := false;
    else
      v_costo := v_costo + round(v_cantidad * v_prod.precio_costo, 2);
    end if;
  end loop;

  update public.ventas
  set total = v_total, costo_total = v_costo, costo_completo = v_costo_ok
  where id = v_venta_id;

  return v_venta_id;
end;
$$;

create or replace function public.anular_venta(p_venta_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_venta public.ventas%rowtype;
  v_item  public.venta_items%rowtype;
  v_stock numeric;
begin
  select * into v_venta from public.ventas where id = p_venta_id for update;
  if not found or not public.es_miembro(v_venta.negocio_id) then
    raise exception 'Venta no encontrada';
  end if;
  if not public.es_admin(v_venta.negocio_id)
     and not (v_venta.creado_por = auth.uid() and v_venta.fecha > now() - interval '30 minutes') then
    raise exception 'Solo puedes anular tus propias ventas durante los primeros 30 minutos';
  end if;
  if v_venta.estado = 'anulada' then
    raise exception 'La venta ya estaba anulada';
  end if;

  for v_item in select * from public.venta_items where venta_id = p_venta_id loop
    if v_item.producto_id is not null and exists (select 1 from public.productos where id = v_item.producto_id) then
      v_stock := public._sumar_stock(v_item.producto_id, v_venta.sucursal_id, v_item.cantidad);
      insert into public.movimientos_inventario (negocio_id, sucursal_id, producto_id, tipo, cantidad, stock_resultante, venta_id, creado_por)
      values (v_venta.negocio_id, v_venta.sucursal_id, v_item.producto_id, 'anulacion', v_item.cantidad, v_stock, p_venta_id, auth.uid());
    end if;
  end loop;

  update public.ventas
  set estado = 'anulada', anulada_por = auth.uid(), anulada_en = now()
  where id = p_venta_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Stock por sucursal
-- ---------------------------------------------------------------------
drop function public.mover_stock(uuid, numeric, text, text);
create function public.mover_stock(
  p_producto_id uuid,
  p_sucursal_id uuid,
  p_cantidad    numeric,
  p_tipo        text default 'entrada',
  p_nota        text default null
)
returns numeric
language plpgsql security definer set search_path = public
as $$
declare
  v_prod  public.productos%rowtype;
  v_nuevo numeric;
begin
  if p_tipo not in ('inicial', 'entrada', 'ajuste') then
    raise exception 'Tipo de movimiento inválido';
  end if;
  if p_cantidad is null or p_cantidad = 0 then
    raise exception 'La cantidad no puede ser cero';
  end if;
  if p_tipo = 'entrada' and p_cantidad < 0 then
    raise exception 'Una entrada debe ser positiva';
  end if;

  select * into v_prod from public.productos where id = p_producto_id for update;
  if not found or not public.es_miembro(v_prod.negocio_id) then
    raise exception 'Producto no encontrado';
  end if;
  if not exists (select 1 from public.sucursales where id = p_sucursal_id and negocio_id = v_prod.negocio_id) then
    raise exception 'Sucursal inválida';
  end if;
  if not public.puede_operar(p_sucursal_id) then
    raise exception 'No puedes mover stock en esta sucursal';
  end if;
  if p_tipo <> 'entrada' and not public.es_admin(v_prod.negocio_id) then
    raise exception 'Solo el dueño o un administrador puede corregir el stock';
  end if;

  v_nuevo := public._sumar_stock(p_producto_id, p_sucursal_id, p_cantidad);

  insert into public.movimientos_inventario (negocio_id, sucursal_id, producto_id, tipo, cantidad, stock_resultante, nota, creado_por)
  values (v_prod.negocio_id, p_sucursal_id, p_producto_id, p_tipo, p_cantidad, v_nuevo, p_nota, auth.uid());

  return v_nuevo;
end;
$$;

-- Traspaso entre sucursales (dueño/admin)
create or replace function public.transferir_stock(
  p_producto_id uuid,
  p_origen_id   uuid,
  p_destino_id  uuid,
  p_cantidad    numeric,
  p_nota        text default null
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_prod       public.productos%rowtype;
  v_disponible numeric;
  v_origen     text;
  v_destino    text;
  v_stock      numeric;
begin
  if p_cantidad is null or p_cantidad <= 0 then
    raise exception 'La cantidad debe ser mayor a cero';
  end if;
  if p_origen_id = p_destino_id then
    raise exception 'Elige dos sucursales distintas';
  end if;

  select * into v_prod from public.productos where id = p_producto_id for update;
  if not found or not public.es_admin(v_prod.negocio_id) then
    raise exception 'Solo el dueño o un administrador puede hacer traspasos';
  end if;

  select nombre into v_origen  from public.sucursales where id = p_origen_id  and negocio_id = v_prod.negocio_id;
  select nombre into v_destino from public.sucursales where id = p_destino_id and negocio_id = v_prod.negocio_id;
  if v_origen is null or v_destino is null then
    raise exception 'Sucursal inválida';
  end if;

  select coalesce((select stock from public.stock_sucursal
                   where producto_id = p_producto_id and sucursal_id = p_origen_id), 0)
  into v_disponible;
  if v_disponible < p_cantidad then
    raise exception 'En % solo hay % disponibles', v_origen, v_disponible;
  end if;

  v_stock := public._sumar_stock(p_producto_id, p_origen_id, -p_cantidad);
  insert into public.movimientos_inventario (negocio_id, sucursal_id, producto_id, tipo, cantidad, stock_resultante, nota, creado_por)
  values (v_prod.negocio_id, p_origen_id, p_producto_id, 'traspaso', -p_cantidad, v_stock,
          trim('Hacia ' || v_destino || coalesce(' · ' || p_nota, '')), auth.uid());

  v_stock := public._sumar_stock(p_producto_id, p_destino_id, p_cantidad);
  insert into public.movimientos_inventario (negocio_id, sucursal_id, producto_id, tipo, cantidad, stock_resultante, nota, creado_por)
  values (v_prod.negocio_id, p_destino_id, p_producto_id, 'traspaso', p_cantidad, v_stock,
          trim('Desde ' || v_origen || coalesce(' · ' || p_nota, '')), auth.uid());
end;
$$;

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------
grant select on public.sucursales, public.stock_sucursal to authenticated;
grant insert, update, delete on public.sucursales to authenticated;
revoke all on public.sucursales, public.stock_sucursal from anon;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
-- Helper interno: nadie lo llama directamente
revoke execute on function public._sumar_stock(uuid, uuid, numeric) from authenticated;
