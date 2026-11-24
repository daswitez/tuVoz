-- =====================================================================
-- Esquema inicial: perfiles, negocios con equipo y roles, invitaciones,
-- categorías, productos, ventas e inventario.
-- Ejecutar en Supabase: SQL Editor → pegar todo → Run
-- =====================================================================

create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------
-- Perfiles (nombre visible de cada usuario: "quién registró qué")
-- ---------------------------------------------------------------------
create table public.perfiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  nombre      text not null,
  email       text,
  created_at  timestamptz not null default now()
);

create or replace function public.crear_perfil_para_usuario()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.perfiles (id, nombre, email)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'nombre'), ''), split_part(new.email, '@', 1)),
    new.email
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.crear_perfil_para_usuario();

-- ---------------------------------------------------------------------
-- Negocios y miembros
-- Roles: dueno (todo), admin (gestiona productos y equipo), empleado (vende)
-- ---------------------------------------------------------------------
create table public.negocios (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null check (length(trim(nombre)) > 0),
  moneda      text not null default 'BOB',
  permitir_stock_negativo boolean not null default false,
  creado_por  uuid references public.perfiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table public.miembros (
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  user_id     uuid not null references public.perfiles(id) on delete cascade,
  rol         text not null default 'empleado' check (rol in ('dueno', 'admin', 'empleado')),
  created_at  timestamptz not null default now(),
  primary key (negocio_id, user_id)
);
create index miembros_user_idx on public.miembros(user_id);

-- Helpers para RLS. SECURITY DEFINER para no recursar en las políticas de miembros.
create or replace function public.rol_en(p_negocio_id uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select rol from public.miembros where negocio_id = p_negocio_id and user_id = auth.uid();
$$;

create or replace function public.es_miembro(p_negocio_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.rol_en(p_negocio_id) is not null;
$$;

create or replace function public.es_admin(p_negocio_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(public.rol_en(p_negocio_id) in ('dueno', 'admin'), false);
$$;

create or replace function public.comparte_negocio(p_user_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.miembros a
    join public.miembros b on a.negocio_id = b.negocio_id
    where a.user_id = auth.uid() and b.user_id = p_user_id
  );
$$;

-- ---------------------------------------------------------------------
-- Invitaciones (código corto + QR con enlace /unirse?codigo=XXXX)
-- ---------------------------------------------------------------------
create table public.invitaciones (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  codigo      text not null unique,
  rol         text not null default 'empleado' check (rol in ('admin', 'empleado')),
  usos_max    int check (usos_max is null or usos_max > 0),  -- null = ilimitado
  usos        int not null default 0,
  expira_en   timestamptz not null,
  creado_por  uuid references public.perfiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index invitaciones_negocio_idx on public.invitaciones(negocio_id);

-- ---------------------------------------------------------------------
-- Categorías
-- ---------------------------------------------------------------------
create table public.categorias (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  nombre      text not null check (length(trim(nombre)) > 0),
  color       text,
  created_at  timestamptz not null default now()
);
create unique index categorias_nombre_unico on public.categorias(negocio_id, lower(nombre));

-- ---------------------------------------------------------------------
-- Productos
-- ---------------------------------------------------------------------
create table public.productos (
  id            uuid primary key default gen_random_uuid(),
  negocio_id    uuid not null references public.negocios(id) on delete cascade,
  categoria_id  uuid references public.categorias(id) on delete set null,
  nombre        text not null check (length(trim(nombre)) > 0),
  descripcion   text,
  -- Sinónimos para que el asistente lo encuentre ("tela tomé", "oveja 50")
  alias         text[] not null default '{}',
  unidad        text not null default 'unidad',  -- unidad, metro, kg, litro, rollo, paquete...
  precio_venta  numeric(12,2) not null check (precio_venta >= 0),
  precio_costo  numeric(12,2) check (precio_costo >= 0),  -- opcional
  stock         numeric(12,3) not null default 0,
  stock_minimo  numeric(12,3) not null default 0,
  foto_path     text,
  activo        boolean not null default true,
  creado_por    uuid references public.perfiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index productos_negocio_idx on public.productos(negocio_id) where activo;
create index productos_categoria_idx on public.productos(categoria_id);
-- Búsqueda difusa (la usará el asistente en la fase 3)
create index productos_nombre_trgm on public.productos using gin (nombre gin_trgm_ops);

create or replace function public.tocar_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger productos_updated_at
  before update on public.productos
  for each row execute function public.tocar_updated_at();

-- ---------------------------------------------------------------------
-- Ventas
-- ---------------------------------------------------------------------
create table public.ventas (
  id           uuid primary key default gen_random_uuid(),
  negocio_id   uuid not null references public.negocios(id) on delete cascade,
  creado_por   uuid references public.perfiles(id) on delete set null,
  fecha        timestamptz not null default now(),
  total        numeric(12,2) not null default 0,
  -- Suma de costos conocidos; si algún item no tiene costo, costo_completo = false
  costo_total  numeric(12,2) not null default 0,
  costo_completo boolean not null default true,
  nota         text,
  origen       text not null default 'manual' check (origen in ('manual', 'chat', 'voz')),
  estado       text not null default 'completada' check (estado in ('completada', 'anulada')),
  anulada_por  uuid references public.perfiles(id) on delete set null,
  anulada_en   timestamptz,
  created_at   timestamptz not null default now()
);
create index ventas_negocio_fecha_idx on public.ventas(negocio_id, fecha desc);

create table public.venta_items (
  id               uuid primary key default gen_random_uuid(),
  venta_id         uuid not null references public.ventas(id) on delete cascade,
  producto_id      uuid references public.productos(id) on delete set null,
  -- Copias al momento de la venta: si luego cambian precios, la historia no se altera
  nombre_producto  text not null,
  unidad           text not null,
  cantidad         numeric(12,3) not null check (cantidad > 0),
  precio_unitario  numeric(12,2) not null check (precio_unitario >= 0),
  costo_unitario   numeric(12,2),
  subtotal         numeric(12,2) generated always as (round(cantidad * precio_unitario, 2)) stored
);
create index venta_items_venta_idx on public.venta_items(venta_id);
create index venta_items_producto_idx on public.venta_items(producto_id);

-- ---------------------------------------------------------------------
-- Movimientos de inventario (auditoría de todo cambio de stock)
-- ---------------------------------------------------------------------
create table public.movimientos_inventario (
  id           uuid primary key default gen_random_uuid(),
  negocio_id   uuid not null references public.negocios(id) on delete cascade,
  producto_id  uuid not null references public.productos(id) on delete cascade,
  tipo         text not null check (tipo in ('inicial', 'venta', 'entrada', 'ajuste', 'anulacion')),
  cantidad     numeric(12,3) not null,   -- positivo suma, negativo resta
  stock_resultante numeric(12,3) not null,
  venta_id     uuid references public.ventas(id) on delete set null,
  nota         text,
  creado_por   uuid references public.perfiles(id) on delete set null,
  fecha        timestamptz not null default now()
);
create index movimientos_producto_idx on public.movimientos_inventario(producto_id, fecha desc);

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.perfiles               enable row level security;
alter table public.negocios               enable row level security;
alter table public.miembros               enable row level security;
alter table public.invitaciones           enable row level security;
alter table public.categorias             enable row level security;
alter table public.productos              enable row level security;
alter table public.ventas                 enable row level security;
alter table public.venta_items            enable row level security;
alter table public.movimientos_inventario enable row level security;

create policy "perfiles: ver propio y compañeros" on public.perfiles for select
  using (id = auth.uid() or public.comparte_negocio(id));
create policy "perfiles: editar propio" on public.perfiles for update
  using (id = auth.uid()) with check (id = auth.uid());

create policy "negocio: ver"    on public.negocios for select using (public.es_miembro(id));
create policy "negocio: editar" on public.negocios for update using (public.rol_en(id) = 'dueno');

-- Altas/bajas/cambios de rol solo vía funciones (crear_negocio, unirse_con_codigo, cambiar_rol, quitar_miembro)
create policy "miembros: ver" on public.miembros for select using (public.es_miembro(negocio_id));

create policy "invitaciones: ver (admin)"     on public.invitaciones for select using (public.es_admin(negocio_id));
create policy "invitaciones: revocar (admin)" on public.invitaciones for delete using (public.es_admin(negocio_id));

-- Catálogo: todos lo ven; solo dueño/admin lo modifican
create policy "categorias: ver"       on public.categorias for select using (public.es_miembro(negocio_id));
create policy "categorias: gestionar" on public.categorias for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));

create policy "productos: ver"       on public.productos for select using (public.es_miembro(negocio_id));
create policy "productos: gestionar" on public.productos for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));

-- Ventas y movimientos: lectura directa; escritura solo vía funciones RPC
create policy "ventas: ver"      on public.ventas for select using (public.es_miembro(negocio_id));
create policy "venta_items: ver" on public.venta_items for select using (
  exists (select 1 from public.ventas v where v.id = venta_id and public.es_miembro(v.negocio_id))
);
create policy "movimientos: ver" on public.movimientos_inventario for select using (public.es_miembro(negocio_id));

-- ---------------------------------------------------------------------
-- RPC: crear negocio (quien lo crea queda como dueño)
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
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- RPC: invitaciones
-- ---------------------------------------------------------------------
create or replace function public.crear_invitacion(
  p_negocio_id uuid,
  p_rol        text default 'empleado',
  p_usos_max   int default 1,
  p_dias       int default 7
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

  loop
    v_codigo := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from public.invitaciones where codigo = v_codigo);
  end loop;

  insert into public.invitaciones (negocio_id, codigo, rol, usos_max, expira_en, creado_por)
  values (p_negocio_id, v_codigo, p_rol, p_usos_max, now() + make_interval(days => greatest(coalesce(p_dias, 7), 1)), auth.uid());

  return v_codigo;
end;
$$;

-- Vista previa antes de unirse (no expone nada más que nombre y rol)
create or replace function public.ver_invitacion(p_codigo text)
returns table (negocio_nombre text, rol text, valida boolean, ya_miembro boolean)
language sql stable security definer set search_path = public
as $$
  select n.nombre,
         i.rol,
         (i.expira_en > now() and (i.usos_max is null or i.usos < i.usos_max)),
         exists (select 1 from public.miembros m where m.negocio_id = i.negocio_id and m.user_id = auth.uid())
  from public.invitaciones i
  join public.negocios n on n.id = i.negocio_id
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
    return v_inv.negocio_id;  -- ya es miembro: no consume el código
  end if;

  if v_inv.expira_en <= now() then
    raise exception 'El código expiró';
  end if;
  if v_inv.usos_max is not null and v_inv.usos >= v_inv.usos_max then
    raise exception 'El código ya fue usado';
  end if;

  insert into public.miembros (negocio_id, user_id, rol) values (v_inv.negocio_id, auth.uid(), v_inv.rol);
  update public.invitaciones set usos = usos + 1 where id = v_inv.id;
  return v_inv.negocio_id;
end;
$$;

-- ---------------------------------------------------------------------
-- RPC: gestión del equipo
-- Reglas: nadie cambia su propio rol; solo el dueño toca a admins/dueños
-- o asciende a admin/dueño; siempre queda al menos un dueño.
-- ---------------------------------------------------------------------
create or replace function public.cambiar_rol(p_negocio_id uuid, p_user_id uuid, p_rol text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_mi_rol   text := public.rol_en(p_negocio_id);
  v_rol_actual text;
begin
  if v_mi_rol not in ('dueno', 'admin') or v_mi_rol is null then
    raise exception 'No tienes permiso para cambiar cargos';
  end if;
  if p_rol not in ('dueno', 'admin', 'empleado') then
    raise exception 'Rol inválido';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'No puedes cambiar tu propio cargo';
  end if;

  select rol into v_rol_actual from public.miembros where negocio_id = p_negocio_id and user_id = p_user_id for update;
  if not found then
    raise exception 'Esa persona no es parte del negocio';
  end if;

  if v_mi_rol <> 'dueno' and (v_rol_actual <> 'empleado' or p_rol <> 'empleado') then
    raise exception 'Solo el dueño puede asignar o quitar cargos de administrador o dueño';
  end if;

  update public.miembros set rol = p_rol where negocio_id = p_negocio_id and user_id = p_user_id;
end;
$$;

create or replace function public.quitar_miembro(p_negocio_id uuid, p_user_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_mi_rol     text := public.rol_en(p_negocio_id);
  v_rol_actual text;
begin
  if v_mi_rol is null then
    raise exception 'No perteneces a este negocio';
  end if;

  select rol into v_rol_actual from public.miembros where negocio_id = p_negocio_id and user_id = p_user_id for update;
  if not found then
    raise exception 'Esa persona no es parte del negocio';
  end if;

  if p_user_id = auth.uid() then
    -- Salir del negocio
    if v_rol_actual = 'dueno'
       and (select count(*) from public.miembros where negocio_id = p_negocio_id and rol = 'dueno') = 1 then
      raise exception 'Eres el único dueño: nombra otro dueño antes de salir';
    end if;
  elsif v_mi_rol = 'admin' then
    if v_rol_actual <> 'empleado' then
      raise exception 'Solo el dueño puede quitar administradores o dueños';
    end if;
  elsif v_mi_rol <> 'dueno' then
    raise exception 'No tienes permiso para quitar personas';
  end if;

  delete from public.miembros where negocio_id = p_negocio_id and user_id = p_user_id;
end;
$$;

-- ---------------------------------------------------------------------
-- RPC: registrar una venta (atómica: venta + items + stock + movimientos)
-- p_items: [{ "producto_id": uuid, "cantidad": num, "precio_unitario": num opcional }]
-- Cualquier miembro puede vender.
-- ---------------------------------------------------------------------
create or replace function public.registrar_venta(
  p_negocio_id uuid,
  p_items      jsonb,
  p_nota       text default null,
  p_origen     text default 'manual'
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_venta_id   uuid;
  v_item       jsonb;
  v_prod       public.productos%rowtype;
  v_cantidad   numeric;
  v_precio     numeric;
  v_total      numeric := 0;
  v_costo      numeric := 0;
  v_costo_ok   boolean := true;
  v_permitir_negativo boolean;
begin
  if not public.es_miembro(p_negocio_id) then
    raise exception 'No perteneces a este negocio' using errcode = '42501';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'La venta no tiene productos';
  end if;

  select permitir_stock_negativo into v_permitir_negativo from public.negocios where id = p_negocio_id;

  insert into public.ventas (negocio_id, creado_por, nota, origen)
  values (p_negocio_id, auth.uid(), p_nota, coalesce(p_origen, 'manual'))
  returning id into v_venta_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_cantidad := (v_item->>'cantidad')::numeric;
    if v_cantidad is null or v_cantidad <= 0 then
      raise exception 'Cantidad inválida';
    end if;

    select * into v_prod from public.productos
    where id = (v_item->>'producto_id')::uuid and negocio_id = p_negocio_id and activo
    for update;
    if not found then
      raise exception 'Producto no encontrado';
    end if;

    if not v_permitir_negativo and v_prod.stock < v_cantidad then
      raise exception 'Stock insuficiente de "%": hay %, se piden %', v_prod.nombre, v_prod.stock, v_cantidad;
    end if;

    v_precio := coalesce((v_item->>'precio_unitario')::numeric, v_prod.precio_venta);

    insert into public.venta_items (venta_id, producto_id, nombre_producto, unidad, cantidad, precio_unitario, costo_unitario)
    values (v_venta_id, v_prod.id, v_prod.nombre, v_prod.unidad, v_cantidad, v_precio, v_prod.precio_costo);

    update public.productos set stock = stock - v_cantidad where id = v_prod.id;

    insert into public.movimientos_inventario (negocio_id, producto_id, tipo, cantidad, stock_resultante, venta_id, creado_por)
    values (p_negocio_id, v_prod.id, 'venta', -v_cantidad, v_prod.stock - v_cantidad, v_venta_id, auth.uid());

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

-- ---------------------------------------------------------------------
-- RPC: anular una venta (devuelve el stock)
-- Dueño/admin: cualquier venta. Empleado: solo las suyas, hasta 30 min después.
-- ---------------------------------------------------------------------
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
    if v_item.producto_id is not null then
      update public.productos set stock = stock + v_item.cantidad
      where id = v_item.producto_id
      returning stock into v_stock;

      if found then
        insert into public.movimientos_inventario (negocio_id, producto_id, tipo, cantidad, stock_resultante, venta_id, creado_por)
        values (v_venta.negocio_id, v_item.producto_id, 'anulacion', v_item.cantidad, v_stock, p_venta_id, auth.uid());
      end if;
    end if;
  end loop;

  update public.ventas
  set estado = 'anulada', anulada_por = auth.uid(), anulada_en = now()
  where id = p_venta_id;
end;
$$;

-- ---------------------------------------------------------------------
-- RPC: mover stock
-- 'entrada' (llegó mercadería): cualquier miembro.
-- 'inicial' y 'ajuste' (corrección de conteo): dueño/admin.
-- ---------------------------------------------------------------------
create or replace function public.mover_stock(
  p_producto_id uuid,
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
  if p_tipo <> 'entrada' and not public.es_admin(v_prod.negocio_id) then
    raise exception 'Solo el dueño o un administrador puede corregir el stock';
  end if;

  v_nuevo := v_prod.stock + p_cantidad;
  update public.productos set stock = v_nuevo where id = p_producto_id;

  insert into public.movimientos_inventario (negocio_id, producto_id, tipo, cantidad, stock_resultante, nota, creado_por)
  values (v_prod.negocio_id, p_producto_id, p_tipo, p_cantidad, v_nuevo, p_nota, auth.uid());

  return v_nuevo;
end;
$$;

-- Ninguna función de escritura es invocable sin sesión
revoke execute on function public.crear_negocio(text, text) from anon;
revoke execute on function public.crear_invitacion(uuid, text, int, int) from anon;
revoke execute on function public.ver_invitacion(text) from anon;
revoke execute on function public.unirse_con_codigo(text) from anon;
revoke execute on function public.cambiar_rol(uuid, uuid, text) from anon;
revoke execute on function public.quitar_miembro(uuid, uuid) from anon;
revoke execute on function public.registrar_venta(uuid, jsonb, text, text) from anon;
revoke execute on function public.anular_venta(uuid) from anon;
revoke execute on function public.mover_stock(uuid, numeric, text, text) from anon;

-- ---------------------------------------------------------------------
-- Storage: bucket público de fotos de productos.
-- Ruta: {negocio_id}/{archivo}. Solo dueño/admin suben o borran.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('productos', 'productos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "fotos: subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'productos' and public.es_admin(((storage.foldername(name))[1])::uuid));

create policy "fotos: actualizar" on storage.objects for update to authenticated
  using (bucket_id = 'productos' and public.es_admin(((storage.foldername(name))[1])::uuid));

create policy "fotos: borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'productos' and public.es_admin(((storage.foldername(name))[1])::uuid));
